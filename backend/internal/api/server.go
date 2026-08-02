// Package api wires the HTTP layer: router, middleware, and handlers.
package api

import (
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/shemigam1/small-o/backend/internal/auth"
	"github.com/shemigam1/small-o/backend/internal/config"
	"github.com/shemigam1/small-o/backend/internal/store"
)

type Server struct {
	cfg           config.Config
	pool          *pgxpool.Pool
	q             *store.Queries
	issuer        *auth.Issuer
	queue         *asynq.Client
	inspector     *asynq.Inspector
	loginThrottle *loginThrottle

	// runSem bounds concurrent synchronous sample runs so Run-spam can't spawn
	// unlimited sandbox containers in the API process.
	runSem chan struct{}

	// leaderboard read-through cache: many users poll it, but it changes slowly,
	// so serve a recent snapshot and recompute at most once per TTL.
	lbMu     sync.Mutex
	lbData   []byte
	lbExpiry time.Time
}

func NewServer(cfg config.Config, pool *pgxpool.Pool, queue *asynq.Client) *Server {
	q := store.New(pool)
	return &Server{
		cfg:           cfg,
		pool:          pool,
		q:             q,
		issuer:        auth.NewIssuer(cfg.JWTSecret, cfg.JWTTTL),
		queue:         queue,
		inspector:     asynq.NewInspector(asynq.RedisClientOpt{Addr: cfg.RedisAddr}),
		loginThrottle: newLoginThrottle(),
		runSem:        make(chan struct{}, cfg.RunConcurrency),
	}
}

const leaderboardCacheTTL = 2 * time.Second

func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(chimw.Timeout(30 * time.Second))
	r.Use(s.cors)

	r.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	r.Route("/api", func(r chi.Router) {
		// Public auth.
		r.Post("/auth/register", s.handleRegister)
		r.Post("/auth/login", s.handleLogin)

		// Public event/problem browsing.
		r.Get("/event", s.handleGetEvent)
		r.Get("/problems", s.handleListOpenProblems)

		// Authenticated routes.
		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Get("/me", s.handleMe)
			r.Get("/leaderboard", s.handleLeaderboard)
			r.Get("/my/problems", s.handleListMyProblems)
			r.Get("/problems/{id}", s.handleGetProblem)
			r.Post("/problems/{id}/submissions", s.handleCreateSubmission)
			r.Post("/problems/{id}/run", s.handleRunCode)
			r.Get("/submissions/{id}", s.handleGetSubmission)
		})

		// Admin routes.
		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth, s.requireAdmin)
			r.Post("/admin/problems", s.handleCreateProblem)
			r.Put("/admin/problems/{id}", s.handleUpdateProblem)
			r.Delete("/admin/problems/{id}", s.handleDeleteProblem)
			r.Get("/admin/problems", s.handleListAllProblems)
			r.Post("/admin/problems/{id}/testcases", s.handleAddTestcase)
			r.Get("/admin/problems/{id}/testcases", s.handleListTestcases)
			r.Post("/admin/problems/{id}/scaling-cases", s.handleAddScalingCase)
			r.Get("/admin/problems/{id}/scaling-cases", s.handleListScalingCases)
			r.Get("/admin/submissions", s.handleListSubmissions)
			r.Get("/admin/participants", s.handleListParticipants)
			r.Get("/admin/queues", s.handleQueueStats)
			r.Put("/admin/event", s.handleSetEvent)
		})
	})

	return r
}

// cors applies permissive CORS suitable for the closed LAN event. Uses
// header-based JWT (no cookies), so "*" is safe.
func (s *Server) cors(next http.Handler) http.Handler {
	allowed := s.cfg.CORSOrigins
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if allowed == "*" {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		} else if origin != "" && originAllowed(origin, allowed) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func originAllowed(origin, list string) bool {
	for _, o := range strings.Split(list, ",") {
		if strings.TrimSpace(o) == origin {
			return true
		}
	}
	return false
}

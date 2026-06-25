package api

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/shemigam1/small-o/backend/internal/store"
)

type problemInput struct {
	Title             string   `json:"title"`
	Statement         string   `json:"statement"`
	Constraints       string   `json:"constraints"`
	AllowedLanguages  []string `json:"allowed_languages"`
	CorrectnessPoints int32    `json:"correctness_points"`
	ComplexityPoints  int32    `json:"complexity_points"`
	TimeLimitMs       int32    `json:"time_limit_ms"`
	MemoryLimitKb     int32    `json:"memory_limit_kb"`
	IsOpen            bool     `json:"is_open"`
}

func (s *Server) handleCreateProblem(w http.ResponseWriter, r *http.Request) {
	var in problemInput
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	if in.Title == "" {
		writeErr(w, http.StatusBadRequest, "title required")
		return
	}
	normalizeProblemInput(&in)
	p, err := s.q.CreateProblem(r.Context(), store.CreateProblemParams{
		Title:             in.Title,
		Statement:         in.Statement,
		Constraints:       in.Constraints,
		AllowedLanguages:  in.AllowedLanguages,
		CorrectnessPoints: in.CorrectnessPoints,
		ComplexityPoints:  in.ComplexityPoints,
		TimeLimitMs:       defInt(in.TimeLimitMs, 2000),
		MemoryLimitKb:     defInt(in.MemoryLimitKb, 262144),
		IsOpen:            in.IsOpen,
	})
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "could not create problem")
		return
	}
	writeJSON(w, http.StatusCreated, p)
}

func (s *Server) handleUpdateProblem(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}
	var in problemInput
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	normalizeProblemInput(&in)
	p, err := s.q.UpdateProblem(r.Context(), store.UpdateProblemParams{
		ID:                id,
		Title:             in.Title,
		Statement:         in.Statement,
		Constraints:       in.Constraints,
		AllowedLanguages:  in.AllowedLanguages,
		CorrectnessPoints: in.CorrectnessPoints,
		ComplexityPoints:  in.ComplexityPoints,
		TimeLimitMs:       defInt(in.TimeLimitMs, 2000),
		MemoryLimitKb:     defInt(in.MemoryLimitKb, 262144),
		IsOpen:            in.IsOpen,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeErr(w, http.StatusNotFound, "problem not found")
			return
		}
		writeErr(w, http.StatusInternalServerError, "could not update problem")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func (s *Server) handleDeleteProblem(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}
	if err := s.q.DeleteProblem(r.Context(), id); err != nil {
		writeErr(w, http.StatusInternalServerError, "could not delete problem")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListAllProblems(w http.ResponseWriter, r *http.Request) {
	ps, err := s.q.ListProblems(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, ps)
}

func (s *Server) handleListOpenProblems(w http.ResponseWriter, r *http.Request) {
	ps, err := s.q.ListOpenProblems(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, ps)
}

// handleListMyProblems returns open problems enriched with the caller's best
// score and attempt count, so the participant list can show real status.
func (s *Server) handleListMyProblems(w http.ResponseWriter, r *http.Request) {
	c := claimsFrom(r.Context())
	rows, err := s.q.ListOpenProblemsForUser(r.Context(), c.UserID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

// handleGetProblem returns the problem plus its visible (non-hidden) testcases.
func (s *Server) handleGetProblem(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}
	p, err := s.q.GetProblem(r.Context(), id)
	if err != nil {
		writeErr(w, http.StatusNotFound, "problem not found")
		return
	}
	samples, err := s.q.ListVisibleTestcasesByProblem(r.Context(), id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	// The caller's attempt usage, so the editor can show "N / limit left".
	var attempts int32
	if c := claimsFrom(r.Context()); c != nil {
		if stats, err := s.q.UserProblemSubmissionStats(r.Context(), store.UserProblemSubmissionStatsParams{
			UserID: c.UserID, ProblemID: id,
		}); err == nil {
			attempts = stats.Attempts
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"problem":       p,
		"samples":       samples,
		"attempts":      attempts,
		"attempt_limit": s.cfg.MaxAttempts,
	})
}

func (s *Server) handleGetEvent(w http.ResponseWriter, r *http.Request) {
	e, err := s.q.GetEvent(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, e)
}

func (s *Server) handleSetEvent(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name   string `json:"name"`
		IsOpen bool   `json:"is_open"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	e, err := s.q.SetEvent(r.Context(), store.SetEventParams{Name: in.Name, IsOpen: in.IsOpen})
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, e)
}

func parseID(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid id")
		return uuid.Nil, false
	}
	return id, true
}

func defInt(v, def int32) int32 {
	if v == 0 {
		return def
	}
	return v
}

// normalizeProblemInput fills defaults and enforces the policy that the
// complexity bonus pool can't exceed 25% of the correctness pool.
func normalizeProblemInput(in *problemInput) {
	if in.AllowedLanguages == nil {
		in.AllowedLanguages = []string{}
	}
	if in.CorrectnessPoints <= 0 {
		in.CorrectnessPoints = 100
	}
	if in.ComplexityPoints < 0 {
		in.ComplexityPoints = 0
	}
	if maxBonus := in.CorrectnessPoints / 4; in.ComplexityPoints > maxBonus {
		in.ComplexityPoints = maxBonus
	}
}

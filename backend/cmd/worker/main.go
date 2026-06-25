// Command worker runs two asynq servers so the fast correctness pass and the
// slow complexity pass have independent concurrency: correctness drains quickly
// at a deadline, while valgrind work trickles through without starving it.
package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"github.com/shemigam1/small-o/backend/internal/config"
	"github.com/shemigam1/small-o/backend/internal/judge"
	"github.com/shemigam1/small-o/backend/internal/store"
	"github.com/shemigam1/small-o/backend/internal/tasks"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	_ = godotenv.Load()

	cfg, err := config.Load()
	if err != nil {
		log.Error("config", "err", err)
		os.Exit(1)
	}

	pool, err := pgxpool.New(context.Background(), cfg.DatabaseURL)
	if err != nil {
		log.Error("db connect", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	redisOpt := asynq.RedisClientOpt{Addr: cfg.RedisAddr}
	client := asynq.NewClient(redisOpt)
	defer client.Close()
	grader := judge.NewGrader(store.New(pool), log)

	// Correctness server: high concurrency, consumes only the correctness queue.
	correctnessSrv := asynq.NewServer(redisOpt, asynq.Config{
		Concurrency: cfg.GraderConcurrency,
		Queues:      map[string]int{tasks.QueueCorrectness: 1},
		Logger:      slogAdapter{log},
	})
	correctnessMux := asynq.NewServeMux()
	correctnessMux.Handle(tasks.TypeGradeSubmission, tasks.NewGradeHandler(grader, client, log))

	// Complexity server: low concurrency (valgrind is CPU/mem heavy), own queue.
	complexitySrv := asynq.NewServer(redisOpt, asynq.Config{
		Concurrency: cfg.ComplexityConcurrency,
		Queues:      map[string]int{tasks.QueueComplexity: 1},
		Logger:      slogAdapter{log},
	})
	complexityMux := asynq.NewServeMux()
	complexityMux.Handle(tasks.TypeMeasureComplexity, tasks.NewComplexityHandler(grader, log))

	if err := correctnessSrv.Start(correctnessMux); err != nil {
		log.Error("start correctness server", "err", err)
		os.Exit(1)
	}
	if err := complexitySrv.Start(complexityMux); err != nil {
		log.Error("start complexity server", "err", err)
		os.Exit(1)
	}
	log.Info("grading worker started",
		"correctness_concurrency", cfg.GraderConcurrency,
		"complexity_concurrency", cfg.ComplexityConcurrency, "redis", cfg.RedisAddr)

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	correctnessSrv.Shutdown()
	complexitySrv.Shutdown()
	log.Info("worker shutdown complete")
}

// slogAdapter bridges asynq.Logger to slog.
type slogAdapter struct{ l *slog.Logger }

func (s slogAdapter) Debug(args ...any) { s.l.Debug("asynq", "msg", args) }
func (s slogAdapter) Info(args ...any)  { s.l.Info("asynq", "msg", args) }
func (s slogAdapter) Warn(args ...any)  { s.l.Warn("asynq", "msg", args) }
func (s slogAdapter) Error(args ...any) { s.l.Error("asynq", "msg", args) }
func (s slogAdapter) Fatal(args ...any) { s.l.Error("asynq-fatal", "msg", args); os.Exit(1) }

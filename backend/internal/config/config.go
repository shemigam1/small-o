package config

import (
	"fmt"
	"os"
	"strconv"
	"time"
)

// Config holds runtime configuration, populated from the environment.
type Config struct {
	DatabaseURL string
	RedisAddr   string
	JWTSecret   string
	JWTTTL      time.Duration
	HTTPAddr    string // bind address; ":8080" => all interfaces (LAN deploy)
	CORSOrigins string // comma-separated, or "*"
	// GraderConcurrency: parallel CORRECTNESS grades. Can be raised now that
	// complexity uses deterministic instruction counting (immune to CPU
	// contention), so the old "keep it at 2 for timing integrity" no longer
	// applies. ComplexityConcurrency: parallel valgrind passes (CPU/mem heavy, so
	// kept lower).
	GraderConcurrency     int
	ComplexityConcurrency int
	// RunConcurrency bounds synchronous "Run against samples" executions in the
	// API process so a flood of Run clicks can't spawn unlimited containers.
	RunConcurrency int
	// MaxAttempts caps submissions per (user, problem). SubmissionCooldown is the
	// minimum gap between a user's submissions to the same problem.
	MaxAttempts        int
	SubmissionCooldown time.Duration
}

// Load reads configuration from the environment, applying sane defaults for
// local development. Bind defaults to all interfaces per the LAN deploy plan.
func Load() (Config, error) {
	c := Config{
		DatabaseURL: env("DATABASE_URL", "postgres://smallo:smallo@localhost:5432/smallo?sslmode=disable"),
		RedisAddr:   env("REDIS_ADDR", "localhost:6379"),
		JWTSecret:   env("JWT_SECRET", "dev-insecure-change-me"),
		HTTPAddr:          env("HTTP_ADDR", ":8080"),
		CORSOrigins:       env("CORS_ORIGINS", "*"),
		JWTTTL:             24 * time.Hour,
		GraderConcurrency:     envInt("GRADER_CONCURRENCY", 6),
		ComplexityConcurrency: envInt("COMPLEXITY_CONCURRENCY", 2),
		RunConcurrency:        envInt("RUN_CONCURRENCY", 4),
		MaxAttempts:           envInt("MAX_ATTEMPTS", 10),
		SubmissionCooldown: time.Duration(envInt("SUBMISSION_COOLDOWN_SECONDS", 15)) * time.Second,
	}
	if c.JWTSecret == "" {
		return c, fmt.Errorf("JWT_SECRET must be set")
	}
	return c, nil
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func envInt(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

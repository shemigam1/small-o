// Package tasks defines the asynq job types shared by the API (producer) and
// the worker (consumer). Grading is split across two queues: a fast CORRECTNESS
// pass (high concurrency) returns the verdict quickly, and on success enqueues a
// slower COMPLEXITY pass (low concurrency, deterministic valgrind) that folds in
// the bonus afterward — so the verdict isn't blocked behind the slow work.
package tasks

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/shemigam1/small-o/backend/internal/judge"
)

const (
	TypeGradeSubmission   = "submission:grade"
	TypeMeasureComplexity = "submission:complexity"

	QueueCorrectness = "correctness"
	QueueComplexity  = "complexity"
)

type Payload struct {
	SubmissionID uuid.UUID `json:"submission_id"`
}

func newTask(typ string, id uuid.UUID, opts ...asynq.Option) (*asynq.Task, error) {
	b, err := json.Marshal(Payload{SubmissionID: id})
	if err != nil {
		return nil, err
	}
	return asynq.NewTask(typ, b, opts...), nil
}

// NewGradeTask is the correctness pass (what the API enqueues on submit).
func NewGradeTask(id uuid.UUID) (*asynq.Task, error) {
	return newTask(TypeGradeSubmission, id,
		asynq.Queue(QueueCorrectness), asynq.MaxRetry(3),
		asynq.Timeout(5*time.Minute), asynq.Retention(24*time.Hour))
}

// NewComplexityTask is the follow-up valgrind pass (enqueued by the worker).
func NewComplexityTask(id uuid.UUID) (*asynq.Task, error) {
	return newTask(TypeMeasureComplexity, id,
		asynq.Queue(QueueComplexity), asynq.MaxRetry(2),
		asynq.Timeout(15*time.Minute), asynq.Retention(24*time.Hour))
}

// GradeHandler runs the correctness pass and, on a fully-correct submission in a
// measurable language, enqueues the complexity pass.
type GradeHandler struct {
	grader *judge.Grader
	client *asynq.Client
	log    *slog.Logger
}

func NewGradeHandler(g *judge.Grader, client *asynq.Client, log *slog.Logger) *GradeHandler {
	return &GradeHandler{grader: g, client: client, log: log}
}

func (h *GradeHandler) ProcessTask(ctx context.Context, t *asynq.Task) error {
	var p Payload
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("unmarshal payload: %v: %w", err, asynq.SkipRetry)
	}

	eligible, err := h.grader.GradeCorrectness(ctx, p.SubmissionID)
	if err != nil {
		retried, _ := asynq.GetRetryCount(ctx)
		max, _ := asynq.GetMaxRetry(ctx)
		h.log.Error("correctness grade failed", "submission", p.SubmissionID, "retry", retried, "err", err)
		if retried >= max {
			h.grader.MarkError(ctx, p.SubmissionID, err.Error())
		}
		return err
	}

	if eligible {
		if task, err := NewComplexityTask(p.SubmissionID); err == nil {
			if _, err := h.client.EnqueueContext(ctx, task); err != nil {
				h.log.Error("enqueue complexity", "submission", p.SubmissionID, "err", err)
			}
		}
	}
	return nil
}

// ComplexityHandler runs the deterministic complexity measurement and folds the
// bonus into the (already DONE) submission. A failure just leaves the submission
// at its correctness score.
type ComplexityHandler struct {
	grader *judge.Grader
	log    *slog.Logger
}

func NewComplexityHandler(g *judge.Grader, log *slog.Logger) *ComplexityHandler {
	return &ComplexityHandler{grader: g, log: log}
}

func (h *ComplexityHandler) ProcessTask(ctx context.Context, t *asynq.Task) error {
	var p Payload
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("unmarshal payload: %v: %w", err, asynq.SkipRetry)
	}
	if err := h.grader.GradeComplexity(ctx, p.SubmissionID); err != nil {
		h.log.Error("complexity grade failed", "submission", p.SubmissionID, "err", err)
		return err
	}
	return nil
}

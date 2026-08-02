package api

import (
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/shemigam1/small-o/backend/internal/judge"
	"github.com/shemigam1/small-o/backend/internal/store"
	"github.com/shemigam1/small-o/backend/internal/tasks"
)

const maxCodeBytes = 256 * 1024 // 256 KB source cap

func (s *Server) handleCreateSubmission(w http.ResponseWriter, r *http.Request) {
	problemID, ok := parseID(w, r)
	if !ok {
		return
	}
	var in struct {
		Language string `json:"language"`
		Code     string `json:"code"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	if in.Code == "" || in.Language == "" {
		writeErr(w, http.StatusBadRequest, "language and code required")
		return
	}
	if len(in.Code) > maxCodeBytes {
		writeErr(w, http.StatusRequestEntityTooLarge, "submission too large")
		return
	}
	if !slices.Contains(judge.SupportedLanguages(), in.Language) {
		writeErr(w, http.StatusBadRequest, "unsupported language")
		return
	}

	// The event must be open for anyone to submit (global kill-switch).
	if ev, err := s.q.GetEvent(r.Context()); err == nil && !ev.IsOpen {
		writeErr(w, http.StatusForbidden, "the event is closed")
		return
	}

	prob, err := s.q.GetProblem(r.Context(), problemID)
	if err != nil {
		writeErr(w, http.StatusNotFound, "problem not found")
		return
	}
	if !prob.IsOpen {
		writeErr(w, http.StatusForbidden, "problem is not open")
		return
	}
	if len(prob.AllowedLanguages) > 0 && !slices.Contains(prob.AllowedLanguages, in.Language) {
		writeErr(w, http.StatusBadRequest, "language not allowed for this problem")
		return
	}

	c := claimsFrom(r.Context())

	// Resubmission policy: cap attempts and enforce a cooldown per (user, problem)
	// so a deadline rush can't clog the single-host grader.
	if stats, err := s.q.UserProblemSubmissionStats(r.Context(), store.UserProblemSubmissionStatsParams{
		UserID: c.UserID, ProblemID: problemID,
	}); err == nil {
		if int(stats.Attempts) >= s.cfg.MaxAttempts {
			writeErr(w, http.StatusForbidden,
				fmt.Sprintf("attempt limit reached (%d per problem)", s.cfg.MaxAttempts))
			return
		}
		if stats.LastAt.Valid {
			if wait := s.cfg.SubmissionCooldown - time.Since(stats.LastAt.Time); wait > 0 {
				writeErr(w, http.StatusTooManyRequests,
					fmt.Sprintf("please wait %ds before resubmitting", int(wait.Seconds())+1))
				return
			}
		}
	}

	sub, err := s.q.CreateSubmission(r.Context(), store.CreateSubmissionParams{
		UserID: c.UserID, ProblemID: problemID, Language: in.Language, Code: in.Code,
	})
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "could not create submission")
		return
	}

	// Enqueue grading; the worker picks it up with bounded concurrency. The
	// submission row stays PENDING until the worker transitions it.
	task, err := tasks.NewGradeTask(sub.ID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "could not build grading task")
		return
	}
	if _, err := s.queue.EnqueueContext(r.Context(), task); err != nil {
		writeErr(w, http.StatusInternalServerError, "could not enqueue grading")
		return
	}

	writeJSON(w, http.StatusAccepted, sub)
}

func (s *Server) handleGetSubmission(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(w, r)
	if !ok {
		return
	}
	sub, err := s.q.GetSubmission(r.Context(), id)
	if err != nil {
		writeErr(w, http.StatusNotFound, "submission not found")
		return
	}
	c := claimsFrom(r.Context())
	if sub.UserID != c.UserID && !c.IsAdmin {
		writeErr(w, http.StatusForbidden, "not your submission")
		return
	}
	results, err := s.q.ListTestResultsBySubmission(r.Context(), id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	// Hidden testcases carry the hidden inputs in their output — a participant
	// could echo stdin to read them. Strip stdout/stderr on hidden tests for
	// non-admins. (Compile errors are identical across tests, so they still
	// surface on the visible samples.)
	if !c.IsAdmin {
		for i := range results {
			if results[i].Hidden {
				results[i].Stdout = ""
				results[i].Stderr = ""
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"submission": sub, "results": results})
}

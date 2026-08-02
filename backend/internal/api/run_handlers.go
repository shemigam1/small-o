package api

import (
	"net/http"
	"slices"
	"time"

	"github.com/shemigam1/small-o/backend/internal/judge"
)

// handleRunCode executes a participant's code against the problem's VISIBLE
// sample testcases (or a custom stdin) and returns the results synchronously.
// Unlike handleCreateSubmission, it does NOT create a submission, consume an
// attempt, or trigger the cooldown — this is the free, unlimited "Run" button.
// Runs execute in-process (RunBatch shells out to docker), so a bounded
// semaphore caps concurrency to keep a Run-spam flood from overloading the host.
func (s *Server) handleRunCode(w http.ResponseWriter, r *http.Request) {
	problemID, ok := parseID(w, r)
	if !ok {
		return
	}
	var in struct {
		Language    string `json:"language"`
		Code        string `json:"code"`
		CustomInput string `json:"custom_input"`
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

	// The event must be open for anyone to run (global kill-switch).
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

	// Bound concurrency: acquire a slot without blocking so a flood of Run clicks
	// fails fast instead of queueing up unbounded container spawns.
	select {
	case s.runSem <- struct{}{}:
		defer func() { <-s.runSem }()
	default:
		writeErr(w, http.StatusTooManyRequests, "judge busy — try again")
		return
	}

	lim := judge.Limits{
		Wall:     time.Duration(prob.TimeLimitMs) * time.Millisecond,
		MemoryKB: int(prob.MemoryLimitKb),
		Pids:     128,
		CPUs:     "1.0",
	}

	// Custom input: run once with the provided stdin, no pass/expected check.
	if in.CustomInput != "" {
		results, err := judge.RunBatch(r.Context(), in.Language, in.Code, []string{in.CustomInput}, lim)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, "run failed")
			return
		}
		res := results[0]
		writeJSON(w, http.StatusOK, map[string]any{
			"custom": true,
			"result": map[string]any{
				"stdout":    res.Stdout,
				"stderr":    res.Stderr,
				"time_ms":   res.WallMs,
				"timed_out": res.TimedOut,
			},
		})
		return
	}

	// Otherwise run against the visible sample testcases in order.
	cases, err := s.q.ListVisibleTestcasesByProblem(r.Context(), problemID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	if len(cases) == 0 {
		writeErr(w, http.StatusBadRequest, "no sample tests — provide custom input")
		return
	}

	stdins := make([]string, len(cases))
	for i, tc := range cases {
		stdins[i] = tc.Stdin
	}
	results, err := judge.RunBatch(r.Context(), in.Language, in.Code, stdins, lim)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "run failed")
		return
	}

	out := make([]map[string]any, len(cases))
	for i, tc := range cases {
		res := results[i]
		passed := res.ExitCode == 0 && judge.Normalize(res.Stdout) == judge.Normalize(tc.ExpectedStdout)
		// Visible samples: stdin/expected are safe to return to the participant.
		out[i] = map[string]any{
			"ord":       tc.Ord,
			"passed":    passed,
			"stdin":     tc.Stdin,
			"expected":  tc.ExpectedStdout,
			"stdout":    res.Stdout,
			"stderr":    res.Stderr,
			"time_ms":   res.WallMs,
			"timed_out": res.TimedOut,
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"custom": false, "results": out})
}

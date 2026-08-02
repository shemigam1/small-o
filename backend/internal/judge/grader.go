package judge

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/shemigam1/small-o/backend/internal/store"
)

// Grader orchestrates grading of a submission: run every testcase, compute the
// correctness score, persist per-test results, and finalize. Complexity scoring
// (callgrind/massif curve fit) is added in M3 — for now total == correctness.
type Grader struct {
	q   *store.Queries
	log *slog.Logger
}

func NewGrader(q *store.Queries, log *slog.Logger) *Grader {
	return &Grader{q: q, log: log}
}

// MarkError records a terminal grading failure on the submission. Called by the
// worker once retries are exhausted.
func (g *Grader) MarkError(ctx context.Context, submissionID uuid.UUID, msg string) {
	if err := g.q.SetSubmissionStatus(ctx, store.SetSubmissionStatusParams{
		ID: submissionID, Status: store.SubmissionStatusERROR, ErrorMessage: msg,
	}); err != nil {
		g.log.Error("mark error failed", "submission", submissionID, "err", err)
	}
}

// GradeCorrectness runs the functional tests in ONE batched container, scores
// correctness, and finalizes the submission as DONE. It returns true when the
// submission is eligible for the (slower) complexity pass — which the worker
// enqueues as a separate job so the correctness verdict isn't blocked behind it.
// A returned error means an infra/db failure (retryable); a failed *submission*
// (wrong answer, timeout, compile error) is recorded as DONE, not an error.
func (g *Grader) GradeCorrectness(ctx context.Context, submissionID uuid.UUID) (bool, error) {
	sub, err := g.q.GetSubmission(ctx, submissionID)
	if err != nil {
		return false, err
	}
	if err := g.q.SetSubmissionStatus(ctx, store.SetSubmissionStatusParams{
		ID: submissionID, Status: store.SubmissionStatusRUNNING,
	}); err != nil {
		return false, err
	}
	prob, err := g.q.GetProblem(ctx, sub.ProblemID)
	if err != nil {
		return false, err
	}
	cases, err := g.q.ListTestcasesByProblem(ctx, sub.ProblemID)
	if err != nil {
		return false, err
	}

	lim := Limits{
		Wall:     time.Duration(prob.TimeLimitMs) * time.Millisecond,
		MemoryKB: int(prob.MemoryLimitKb),
		Pids:     128,
		CPUs:     "1.0",
	}

	var passedWeight, totalWeight int32
	if len(cases) > 0 {
		stdins := make([]string, len(cases))
		for i, tc := range cases {
			stdins[i] = tc.Stdin
		}
		results, runErr := RunBatch(ctx, sub.Language, sub.Code, stdins, lim)
		if runErr != nil {
			return false, runErr // harness failure: abort, mark ERROR
		}
		for i, tc := range cases {
			totalWeight += tc.Weight
			res := results[i]
			passed := res.ExitCode == 0 && Normalize(res.Stdout) == Normalize(tc.ExpectedStdout)
			if passed {
				passedWeight += tc.Weight
			}
			if _, err := g.q.CreateTestResult(ctx, store.CreateTestResultParams{
				SubmissionID: submissionID,
				TestcaseID:   tc.ID,
				Passed:       passed,
				CpuTimeMs:    int32(res.WallMs),
				MemoryKb:     0,
				Stdout:       truncate(res.Stdout, 4000),
				Stderr:       truncate(res.Stderr, 4000),
			}); err != nil {
				return false, err
			}
		}
	}

	var correctness float64
	if totalWeight > 0 {
		correctness = float64(passedWeight) / float64(totalWeight) * float64(prob.CorrectnessPoints)
	}
	if _, err := g.q.FinalizeSubmission(ctx, store.FinalizeSubmissionParams{
		ID:               submissionID,
		CorrectnessScore: correctness,
		TimePoints:       0,
		SpacePoints:      0,
		TotalScore:       correctness,
	}); err != nil {
		return false, err
	}

	eligible := totalWeight > 0 && passedWeight == totalWeight &&
		ComplexitySupported(sub.Language) && prob.ComplexityPoints > 0
	return eligible, nil
}

// GradeComplexity runs the deterministic complexity measurement and folds the
// bonus into an already-DONE submission (a separate, lower-priority job).
func (g *Grader) GradeComplexity(ctx context.Context, submissionID uuid.UUID) error {
	sub, err := g.q.GetSubmission(ctx, submissionID)
	if err != nil {
		return err
	}
	prob, err := g.q.GetProblem(ctx, sub.ProblemID)
	if err != nil {
		return err
	}
	timeClass, spaceClass, timePoints, spacePoints := g.measureComplexity(ctx, sub, prob)
	return g.q.SetSubmissionComplexity(ctx, store.SetSubmissionComplexityParams{
		ID:                      submissionID,
		TimePoints:              timePoints,
		SpacePoints:             spacePoints,
		InferredTimeComplexity:  timeClass,
		InferredSpaceComplexity: spaceClass,
	})
}

// measureComplexity runs the submission across the problem's scaling cases under
// valgrind, fits the growth curves, and awards points from the complexity pool
// (split evenly between time and space). Failures degrade gracefully to zero.
func (g *Grader) measureComplexity(
	ctx context.Context, sub store.Submission, prob store.Problem,
) (timeClass, spaceClass string, timePoints, spacePoints float64) {
	scaling, err := g.q.ListScalingCasesByProblem(ctx, sub.ProblemID)
	if err != nil || len(scaling) < minScalingPoints {
		return "", "", 0, 0
	}

	var timePts, spacePts []DataPoint
	for ord, sc := range scaling {
		res, mErr := Measure(ctx, Spec{Language: sub.Language, Source: sub.Code, Stdin: sc.Stdin})
		if mErr != nil {
			g.log.Warn("complexity measure failed", "submission", sub.ID, "n", sc.N, "err", mErr)
			continue
		}
		if _, err := g.q.CreateComplexityRun(ctx, store.CreateComplexityRunParams{
			SubmissionID: sub.ID,
			N:            sc.N,
			InstrCount:   res.InstrCount,
			PeakHeapKb:   res.PeakHeapKB,
			Ord:          int32(ord),
		}); err != nil {
			g.log.Error("persist complexity run", "submission", sub.ID, "err", err)
		}
		timePts = append(timePts, DataPoint{N: float64(sc.N), Cost: float64(res.InstrCount)})
		spacePts = append(spacePts, DataPoint{N: float64(sc.N), Cost: float64(res.PeakHeapKB)})
	}

	// Hard policy: complexity bonus can never exceed 25% of the correctness pool,
	// even for problems created before that cap existed.
	pool := float64(prob.ComplexityPoints)
	if cap := float64(prob.CorrectnessPoints) / 4; pool > cap {
		pool = cap
	}
	if class, _, ok := InferComplexity(timePts); ok {
		timeClass = class
		timePoints = ComplexityPoints(class, pool/2)
	}
	if class, _, ok := InferComplexity(spacePts); ok {
		spaceClass = class
		spacePoints = ComplexityPoints(class, pool/2)
	}
	return timeClass, spaceClass, timePoints, spacePoints
}

// Normalize makes output comparison robust to trailing whitespace and line-ending
// differences without being lax about content.
func Normalize(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	lines := strings.Split(s, "\n")
	for i := range lines {
		lines[i] = strings.TrimRight(lines[i], " \t")
	}
	return strings.TrimRight(strings.Join(lines, "\n"), "\n")
}

func truncate(s string, n int) string {
	if len(s) > n {
		return s[:n] + "…(truncated)"
	}
	return s
}

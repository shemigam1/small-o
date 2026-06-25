package judge

import "math"

// Empirical complexity scoring. Submissions are measured deterministically
// (callgrind instruction counts for time, massif peak heap for space — see the
// grader), so a simple curve fit recovers the Big-O class cleanly: for each
// candidate model we fit  cost ≈ a + b·f(n)  and pick the best R². The intercept
// `a` absorbs fixed overhead (interpreter startup, libc), so no separate
// baseline run is needed. This is the approach validated in spike/scorer and
// spike/judge.

type complexityModel struct {
	name string
	f    func(n float64) float64
}

// Ordered simplest → most expensive.
var complexityModels = []complexityModel{
	{"O(1)", func(n float64) float64 { return 1 }},
	{"O(log n)", func(n float64) float64 { return math.Log2(n) }},
	{"O(n)", func(n float64) float64 { return n }},
	{"O(n log n)", func(n float64) float64 { return n * math.Log2(n) }},
	{"O(n^2)", func(n float64) float64 { return n * n }},
	{"O(n^3)", func(n float64) float64 { return n * n * n }},
}

// DataPoint is one (input size, measured cost) sample.
type DataPoint struct {
	N    float64
	Cost float64
}

// minScalingPoints is the fewest measurements we'll classify from.
const minScalingPoints = 4

// fitConfidence is the R² the best model must clear to be trusted.
const fitConfidence = 0.95

// InferComplexity returns the best-fitting Big-O class for the samples. ok is
// false when there are too few points or no model fits well enough to trust —
// in that case the caller should award no complexity points (abstain) rather
// than guess.
func InferComplexity(points []DataPoint) (class string, r2 float64, ok bool) {
	if len(points) < minScalingPoints {
		return "", 0, false
	}
	// Constant cost → O(1). (Every model fits constant data with slope ≈ 0, so
	// catch it explicitly rather than letting the fit pick an arbitrary label.)
	var min, max, sum float64
	min = math.Inf(1)
	for _, p := range points {
		sum += p.Cost
		min = math.Min(min, p.Cost)
		max = math.Max(max, p.Cost)
	}
	mean := sum / float64(len(points))
	if max == min || (mean > 0 && (max-min)/mean < 0.02) {
		return "O(1)", 1, true
	}

	best := math.Inf(-1)
	for _, m := range complexityModels {
		xs := make([]float64, len(points))
		ys := make([]float64, len(points))
		for i, p := range points {
			xs[i] = m.f(p.N)
			ys[i] = p.Cost
		}
		if s := rSquared(xs, ys); s > best {
			best, class = s, m.name
		}
	}
	return class, best, best >= fitConfidence
}

// complexityTier maps a class to the fraction of a point pool it earns. Better
// asymptotic behavior → more points. (A fixed ladder; a problem-relative
// "optimal" target is a future refinement.)
var complexityTier = map[string]float64{
	"O(1)":       1.00,
	"O(log n)":   1.00,
	"O(n)":       0.90,
	"O(n log n)": 0.75,
	"O(n^2)":     0.40,
	"O(n^3)":     0.20,
}

// ComplexityPoints awards points out of `pool` for an inferred class.
func ComplexityPoints(class string, pool float64) float64 {
	return complexityTier[class] * pool
}

// rSquared fits y ≈ a + b·x by least squares and returns the coefficient of
// determination (1.0 = perfect fit).
func rSquared(xs, ys []float64) float64 {
	n := float64(len(xs))
	if n == 0 {
		return 0
	}
	var sx, sy, sxx, sxy float64
	for i := range xs {
		sx += xs[i]
		sy += ys[i]
		sxx += xs[i] * xs[i]
		sxy += xs[i] * ys[i]
	}
	denom := n*sxx - sx*sx
	if denom == 0 {
		return 0 // x is constant (e.g. O(1) feature) — only fits constant y
	}
	b := (n*sxy - sx*sy) / denom
	a := (sy - b*sx) / n
	mean := sy / n
	var ssRes, ssTot float64
	for i := range xs {
		pred := a + b*xs[i]
		ssRes += (ys[i] - pred) * (ys[i] - pred)
		ssTot += (ys[i] - mean) * (ys[i] - mean)
	}
	if ssTot == 0 {
		return 1 // y is constant and we fit it exactly
	}
	return 1 - ssRes/ssTot
}

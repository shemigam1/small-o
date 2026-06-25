package judge

import (
	"math"
	"testing"
)

// Synthetic deterministic costs: a fixed baseline + a class-shaped term, exactly
// what callgrind/massif produce (no noise). The fit must recover the class.
func gen(ns []float64, base, c float64, f func(float64) float64) []DataPoint {
	pts := make([]DataPoint, len(ns))
	for i, n := range ns {
		pts[i] = DataPoint{N: n, Cost: base + c*f(n)}
	}
	return pts
}

func TestInferComplexity(t *testing.T) {
	ns := []float64{1000, 2000, 4000, 8000, 16000}
	cases := []struct {
		name string
		c    float64
		f    func(float64) float64
		want string
	}{
		{"linear", 6, func(n float64) float64 { return n }, "O(n)"},
		{"nlogn", 6, func(n float64) float64 { return n * math.Log2(n) }, "O(n log n)"},
		{"quadratic", 6, func(n float64) float64 { return n * n }, "O(n^2)"},
		{"cubic", 6, func(n float64) float64 { return n * n * n }, "O(n^3)"},
		// log work needs a non-trivial per-step cost to be distinguishable from
		// O(1) at all (otherwise they're the same tier anyway).
		{"logn", 2000, func(n float64) float64 { return math.Log2(n) }, "O(log n)"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			pts := gen(ns, 95000, tc.c, tc.f) // baseline 95k like the real spike
			got, r2, ok := InferComplexity(pts)
			if !ok {
				t.Fatalf("abstained (r2=%.4f), want %s", r2, tc.want)
			}
			if got != tc.want {
				t.Fatalf("got %s (r2=%.4f), want %s", got, r2, tc.want)
			}
		})
	}
}

func TestInferConstant(t *testing.T) {
	pts := gen([]float64{1000, 2000, 4000, 8000}, 4096, 0, func(float64) float64 { return 0 })
	got, _, ok := InferComplexity(pts)
	if !ok || got != "O(1)" {
		t.Fatalf("got %s ok=%v, want O(1)", got, ok)
	}
}

func TestAbstainTooFewPoints(t *testing.T) {
	pts := gen([]float64{1000, 2000}, 1000, 5, func(n float64) float64 { return n })
	if _, _, ok := InferComplexity(pts); ok {
		t.Fatal("expected abstain with < minScalingPoints")
	}
}

func TestComplexityPoints(t *testing.T) {
	if p := ComplexityPoints("O(n)", 20); p != 18 {
		t.Fatalf("O(n) of 20 = %v, want 18", p)
	}
	if p := ComplexityPoints("O(n^2)", 20); p != 8 {
		t.Fatalf("O(n^2) of 20 = %v, want 8", p)
	}
	if p := ComplexityPoints("???", 20); p != 0 {
		t.Fatalf("unknown class should award 0, got %v", p)
	}
}

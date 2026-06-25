// Spike: how well can we empirically classify Big-O from noisy timing data?
//
// We generate synthetic timing series from a KNOWN complexity class, add the
// kinds of noise a real shared-host Judge0 run suffers (multiplicative jitter,
// occasional scheduling stalls, fixed interpreter startup, ms quantization),
// run median-of-k, then try to recover the class with two classifiers:
//
//	A) least-squares fit of  t = a + b*f(n)  for each candidate f, pick best R^2
//	B) log-log power-law fit: estimate exponent p in t ~ n^p, snap to nearest class
//
// We report confusion matrices so we can see WHICH classes are indistinguishable.
//
// Run: go run ./spike/scorer
package main

import (
	"fmt"
	"math"
	"math/rand"
	"sort"
	"text/tabwriter"
	"os"
)

// ---- candidate complexity models ---------------------------------------------

type Model struct {
	name string
	f    func(n float64) float64 // growth feature
}

var models = []Model{
	{"O(1)", func(n float64) float64 { return 1 }},
	{"O(log n)", func(n float64) float64 { return math.Log2(n) }},
	{"O(n)", func(n float64) float64 { return n }},
	{"O(n log n)", func(n float64) float64 { return n * math.Log2(n) }},
	{"O(n^2)", func(n float64) float64 { return n * n }},
	{"O(n^3)", func(n float64) float64 { return n * n * n }},
}

// ---- synthetic measurement generator -----------------------------------------

type Conditions struct {
	startupUS   float64 // fixed per-run overhead (e.g. Python interpreter ~30ms)
	sigma       float64 // lognormal multiplicative jitter (0.05 isolated .. 0.4 contended)
	stallProb   float64 // chance of a scheduling stall on a given run
	stallMax    float64 // stall multiplies time by U(1.5, stallMax)
	quantUS     float64 // measurement quantization (Judge0 ~1ms)
	k           int     // median-of-k
}

// trueTime returns the noise-free work time in microseconds for class f at n,
// scaled so the algorithm's pure work at the largest n is ~120ms (realistic).
func scaleFor(f func(float64) float64, maxN float64) float64 {
	return 120000.0 / f(maxN) // target 120ms pure work at max n
}

func measure(rng *rand.Rand, f func(float64) float64, scale, n float64, c Conditions) float64 {
	samples := make([]float64, c.k)
	for i := 0; i < c.k; i++ {
		work := scale * f(n)
		// lognormal multiplicative jitter
		jit := math.Exp(rng.NormFloat64() * c.sigma)
		t := work*jit + c.startupUS
		// occasional scheduling stall
		if rng.Float64() < c.stallProb {
			t *= 1.5 + rng.Float64()*(c.stallMax-1.5)
		}
		// quantize to measurement resolution
		t = math.Round(t/c.quantUS) * c.quantUS
		samples[i] = t
	}
	sort.Float64s(samples)
	return samples[len(samples)/2] // median
}

// ---- classifier A: best-R^2 over candidate features --------------------------

func r2(xs, ys []float64) float64 {
	n := float64(len(xs))
	var sx, sy, sxx, sxy, syy float64
	for i := range xs {
		sx += xs[i]; sy += ys[i]
		sxx += xs[i] * xs[i]
		sxy += xs[i] * ys[i]
		syy += ys[i] * ys[i]
	}
	denom := n*sxx - sx*sx
	if denom == 0 {
		return 0
	}
	b := (n*sxy - sx*sy) / denom
	a := (sy - b*sx) / n
	var ssRes, ssTot float64
	mean := sy / n
	for i := range xs {
		pred := a + b*xs[i]
		ssRes += (ys[i] - pred) * (ys[i] - pred)
		ssTot += (ys[i] - mean) * (ys[i] - mean)
	}
	if ssTot == 0 {
		return 0
	}
	return 1 - ssRes/ssTot
}

func classifyR2(ns, ts []float64) (string, float64, float64) {
	best, second := -2.0, -2.0
	bestName := "?"
	for _, m := range models {
		xs := make([]float64, len(ns))
		for i, n := range ns {
			xs[i] = m.f(n)
		}
		score := r2(xs, ts)
		if score > best {
			second = best
			best = score
			bestName = m.name
		} else if score > second {
			second = score
		}
	}
	return bestName, best, best - second // name, R^2, margin over runner-up
}

// ---- classifier B: log-log exponent, snapped to nearest class ----------------

func classifyLogLog(ns, ts []float64) string {
	xs := make([]float64, len(ns))
	ys := make([]float64, len(ns))
	for i := range ns {
		xs[i] = math.Log(ns[i])
		ys[i] = math.Log(ts[i])
	}
	// slope = exponent p
	n := float64(len(xs))
	var sx, sy, sxx, sxy float64
	for i := range xs {
		sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]
	}
	p := (n*sxy - sx*sy) / (n*sxx - sx*sx)
	// snap exponent to nearest known class exponent
	type cls struct{ name string; p float64 }
	classes := []cls{{"O(1)", 0}, {"O(log n)", 0.15}, {"O(n)", 1}, {"O(n log n)", 1.15}, {"O(n^2)", 2}, {"O(n^3)", 3}}
	bestName, bestD := "?", math.Inf(1)
	for _, c := range classes {
		if d := math.Abs(p - c.p); d < bestD {
			bestD = d; bestName = c.name
		}
	}
	return bestName
}

// ---- experiment --------------------------------------------------------------

func runExperiment(label string, ns []float64, c Conditions, trials int) {
	rng := rand.New(rand.NewSource(42))
	truth := models // classify among the same set
	idx := map[string]int{}
	for i, m := range truth {
		idx[m.name] = i
	}
	confA := make([][]int, len(truth))
	confB := make([][]int, len(truth))
	for i := range confA {
		confA[i] = make([]int, len(truth))
		confB[i] = make([]int, len(truth))
	}
	var marginSum, marginN float64

	maxN := ns[len(ns)-1]
	for _, m := range truth {
		scale := scaleFor(m.f, maxN)
		for t := 0; t < trials; t++ {
			ts := make([]float64, len(ns))
			for i, n := range ns {
				ts[i] = measure(rng, m.f, scale, n, c)
			}
			gotA, _, margin := classifyR2(ns, ts)
			gotB := classifyLogLog(ns, ts)
			confA[idx[m.name]][idx[gotA]]++
			if jB, ok := idx[gotB]; ok {
				confB[idx[m.name]][jB]++
			}
			if m.name == "O(n)" || m.name == "O(n log n)" {
				marginSum += margin; marginN++
			}
		}
	}

	fmt.Printf("\n========================================================================\n")
	fmt.Printf("%s\n", label)
	fmt.Printf("  n = %v\n", intify(ns))
	fmt.Printf("  startup=%.0fms  jitter=%.0f%%  stallProb=%.0f%%  quant=%.0fms  median-of-%d  trials=%d/class\n",
		c.startupUS/1000, c.sigma*100, c.stallProb*100, c.quantUS/1000, c.k, trials)
	printConfusion("Classifier A (best-R^2 fit)", truth, confA)
	printConfusion("Classifier B (log-log exponent snap)", truth, confB)
	fmt.Printf("  avg R^2 margin between top-2 for O(n)/O(n log n) trials: %.4f  (smaller = less confident)\n", marginSum/marginN)
	bucketAccuracy("Classifier A", truth, confA)
}

// bucketAccuracy collapses the 6-class confusion into coarser, honest buckets.
func bucketAccuracy(tag string, truth []Model, conf [][]int) {
	bucketOf := map[string]int{ // 3 buckets: 0=linearithmic-or-better, 1=quadratic, 2=cubic+
		"O(1)": 0, "O(log n)": 0, "O(n)": 0, "O(n log n)": 0, "O(n^2)": 1, "O(n^3)": 2,
	}
	pair := map[string]int{ // 2 buckets: 0=subquadratic ("efficient"), 1=quadratic-or-worse ("brute force")
		"O(1)": 0, "O(log n)": 0, "O(n)": 0, "O(n log n)": 0, "O(n^2)": 1, "O(n^3)": 1,
	}
	idx := map[string]int{}
	for i, m := range truth {
		idx[m.name] = i
	}
	acc := func(bm map[string]int) {
		for _, tm := range truth {
			ti := idx[tm.name]
			total, correct := 0, 0
			for _, pm := range truth {
				c := conf[ti][idx[pm.name]]
				total += c
				if bm[tm.name] == bm[pm.name] {
					correct += c
				}
			}
			fmt.Printf("%5.0f%% ", 100*float64(correct)/float64(total))
		}
		fmt.Println()
	}
	fmt.Printf("  coarse-bucket accuracy (%s), order [1 logn n nlogn n^2 n^3]:\n", tag)
	fmt.Printf("    3-bucket {<=nlogn | n^2 | n^3}:  "); acc(bucketOf)
	fmt.Printf("    2-bucket {efficient | quad+}:    "); acc(pair)
}

func printConfusion(title string, truth []Model, conf [][]int) {
	fmt.Printf("\n  %s — rows=true, cols=predicted, diagonal=correct\n", title)
	w := tabwriter.NewWriter(os.Stdout, 0, 0, 2, ' ', 0)
	fmt.Fprintf(w, "  true\\pred\t")
	for _, m := range truth {
		fmt.Fprintf(w, "%s\t", short(m.name))
	}
	fmt.Fprintf(w, "ACC\n")
	for i, m := range truth {
		fmt.Fprintf(w, "  %s\t", short(m.name))
		total, correct := 0, conf[i][i]
		for j := range truth {
			total += conf[i][j]
			cell := fmt.Sprintf("%d", conf[i][j])
			if i == j {
				cell = "[" + cell + "]"
			}
			fmt.Fprintf(w, "%s\t", cell)
		}
		acc := 0.0
		if total > 0 {
			acc = 100 * float64(correct) / float64(total)
		}
		fmt.Fprintf(w, "%.0f%%\n", acc)
	}
	w.Flush()
}

func short(s string) string {
	switch s {
	case "O(n log n)":
		return "nlogn"
	case "O(log n)":
		return "logn"
	case "O(n^2)":
		return "n^2"
	case "O(n^3)":
		return "n^3"
	case "O(n)":
		return "n"
	case "O(1)":
		return "1"
	}
	return s
}

func intify(ns []float64) []int {
	out := make([]int, len(ns))
	for i, n := range ns {
		out[i] = int(n)
	}
	return out
}

func main() {
	prdSet := []float64{1000, 5000, 10000, 50000, 100000}
	wideSet := []float64{1000, 4000, 16000, 64000, 256000, 1000000}

	// Scenario 1: PRD's input set, ISOLATED host, native timing (best case).
	runExperiment("SCENARIO 1 — PRD n-set, ISOLATED host (the optimistic case)",
		prdSet, Conditions{startupUS: 5000, sigma: 0.05, stallProb: 0.02, stallMax: 2, quantUS: 1000, k: 5}, 400)

	// Scenario 2: PRD's input set, CONTENDED host (deadline rush — the real event).
	runExperiment("SCENARIO 2 — PRD n-set, CONTENDED host (deadline rush, the realistic case)",
		prdSet, Conditions{startupUS: 30000, sigma: 0.35, stallProb: 0.20, stallMax: 4, quantUS: 1000, k: 5}, 400)

	// Scenario 3: WIDE input set + more points, contended host (what we'd need to do better).
	runExperiment("SCENARIO 3 — WIDE n-set (1k..1M, 6 pts), CONTENDED host",
		wideSet, Conditions{startupUS: 30000, sigma: 0.35, stallProb: 0.20, stallMax: 4, quantUS: 1000, k: 5}, 400)

	// Scenario 4: coarse buckets — collapse to {<=n, n-ish, >=n^2}. Done in post.
	fmt.Printf("\n========================================================================\n")
	fmt.Printf("See analysis printed by the program above. Scenario 4 (coarse buckets)\n")
	fmt.Printf("is computed by merging adjacent classes from Scenario 2/3 confusion.\n")
}

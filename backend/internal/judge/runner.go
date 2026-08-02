// Package judge runs untrusted submissions inside hardened, ephemeral Docker
// containers and (in M3) measures complexity deterministically via callgrind /
// massif. This file is the M1 execution primitive: compile+run once against a
// single stdin, returning stdout/stderr/exit/wall-time.
//
// Isolation per run: no network, all capabilities dropped, no privilege
// escalation, bounded pids/memory/cpu, ephemeral writable tmpfs only, and a
// hard wall-clock kill. The source is injected via an env var (base64) and the
// testcase input via stdin, so there are NO host bind mounts — which keeps this
// robust on Docker Desktop for Mac (no file-sharing dependency).
package judge

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"
	"os/exec"
	"strings"
	"time"
)

type Limits struct {
	Wall     time.Duration
	MemoryKB int
	Pids     int
	CPUs     string // docker --cpus value, e.g. "1.0"
}

func defaultLimits() Limits {
	return Limits{Wall: 5 * time.Second, MemoryKB: 262144, Pids: 128, CPUs: "1.0"}
}

// buildTimeoutSec bounds compilation (defends against compiler bombs). Real
// compiles finish in well under a second.
const buildTimeoutSec = 15

// maxOutputBytes caps captured stdout/stderr per run so a hostile program can't
// exhaust the worker's memory. Kept in sync with the head -c in the scripts.
const maxOutputBytes = 65536

type Spec struct {
	Language string
	Source   string
	Stdin    string
	Limits   Limits
}

type Result struct {
	Stdout   string
	Stderr   string
	ExitCode int
	TimedOut bool
	WallMs   int
}

// RunBatch compiles once and runs the program against every input inside a
// SINGLE container, returning one Result per input (same order). This avoids a
// container spawn per test case — the dominant cost on Docker Desktop. Inputs go
// in as base64 env vars (TC0..TCn), so it's intended for functional test cases
// (small inputs), not the large scaling inputs (which stay one-container-each in
// the complexity pass).
func RunBatch(ctx context.Context, language, source string, stdins []string, lim Limits) ([]Result, error) {
	l, ok := langs[language]
	if !ok {
		return nil, fmt.Errorf("unsupported language %q", language)
	}
	if lim.Wall == 0 {
		lim = defaultLimits()
	}
	wallSec := int(lim.Wall.Seconds())
	if wallSec < 1 {
		wallSec = 1
	}

	args := []string{
		"run", "--rm",
		"--network", "none",
		"--cap-drop", "ALL",
		"--security-opt", "no-new-privileges",
		"--user", "65534:65534", // nobody — untrusted code never runs as root
		"--pids-limit", fmt.Sprintf("%d", lim.Pids),
		"--memory", fmt.Sprintf("%dk", lim.MemoryKB),
		"--memory-swap", fmt.Sprintf("%dk", lim.MemoryKB),
		"--cpus", lim.CPUs,
		"--tmpfs", "/sandbox:exec,size=64m,mode=0777",
		"-w", "/sandbox",
		"-e", "TMPDIR=/sandbox", // gcc temp files land on the writable tmpfs
		"-e", "HOME=/sandbox",
		"-e", "SRC_B64=" + base64.StdEncoding.EncodeToString([]byte(source)),
		"-e", "BUILD_B64=" + base64.StdEncoding.EncodeToString([]byte(l.build)),
		"-e", fmt.Sprintf("NUM_TESTS=%d", len(stdins)),
	}
	for i, s := range stdins {
		args = append(args, "-e", fmt.Sprintf("TC%d=%s", i, base64.StdEncoding.EncodeToString([]byte(s))))
	}

	// Build once under a compile timeout (defends against compiler bombs), then
	// loop the inputs. Output is capped (head -c) so a hostile program can't
	// flood the worker's memory. The build command comes in via env so its own
	// quoting can't collide with the wrapping sh -c.
	script := fmt.Sprintf(`build=$(printf %%s "$BUILD_B64" | base64 -d)
if timeout -s KILL %ds sh -c "$build" 2>build_err; then :; else printf '@@BUILDERR '; head -c 65536 build_err | base64 -w0; printf '\n'; exit 0; fi
i=0
while [ "$i" -lt "$NUM_TESTS" ]; do
  eval "val=\$TC$i"
  printf '%%s' "$val" | base64 -d > in
  st=$(date +%%s%%N)
  timeout -s KILL %ds sh -c '%s' < in > out 2> err
  code=$?
  en=$(date +%%s%%N)
  printf '@@T %%d %%d %%d\n' "$i" "$code" "$(( (en - st) / 1000000 ))"
  printf '@@O '; head -c 65536 out | base64 -w0; printf '\n'
  printf '@@E '; head -c 65536 err | base64 -w0; printf '\n'
  i=$(( i + 1 ))
done`, buildTimeoutSec, wallSec, l.run)

	args = append(args, l.image, "sh", "-c", script)

	runCtx, cancel := context.WithTimeout(ctx, lim.Wall*time.Duration(len(stdins)+1)+60*time.Second)
	defer cancel()

	cmd := exec.CommandContext(runCtx, "docker", args...)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("batch exec failed: %w (stderr: %s)", err, strings.TrimSpace(stderr.String()))
	}
	return parseBatch(stdout.String(), len(stdins)), nil
}

func parseBatch(out string, n int) []Result {
	results := make([]Result, n)
	for i := range results {
		results[i] = Result{ExitCode: -1}
	}
	cur := -1
	for _, ln := range strings.Split(out, "\n") {
		switch {
		case strings.HasPrefix(ln, "@@BUILDERR "):
			b, _ := base64.StdEncoding.DecodeString(strings.TrimPrefix(ln, "@@BUILDERR "))
			for i := range results {
				results[i] = Result{ExitCode: 1, Stderr: string(b)}
			}
			return results
		case strings.HasPrefix(ln, "@@T "):
			var idx, code, wall int
			if _, err := fmt.Sscanf(ln, "@@T %d %d %d", &idx, &code, &wall); err == nil && idx >= 0 && idx < n {
				cur = idx
				results[idx].ExitCode = code
				results[idx].WallMs = wall
				results[idx].TimedOut = code == 124 || code == 137
			}
		case strings.HasPrefix(ln, "@@O ") && cur >= 0:
			b, _ := base64.StdEncoding.DecodeString(strings.TrimPrefix(ln, "@@O "))
			results[cur].Stdout = string(b)
		case strings.HasPrefix(ln, "@@E ") && cur >= 0:
			b, _ := base64.StdEncoding.DecodeString(strings.TrimPrefix(ln, "@@E "))
			results[cur].Stderr = string(b)
		}
	}
	return results
}

// lang describes how to build+run a language inside its image. The script runs
// under `sh -c`, receives the source as $SRC_B64, and reads program input from
// stdin. It must `exec` the user program so signals (timeout kill) propagate.
type lang struct {
	image string
	build string // writes source to a file and compiles; empty stderr on success
	run   string // exec's the program
}

var langs = map[string]lang{
	"python": {
		image: "python:3.12-slim",
		build: `printf '%s' "$SRC_B64" | base64 -d > main.py`,
		run:   `exec python3 main.py`,
	},
	"c": {
		image: "gcc:13",
		build: `printf '%s' "$SRC_B64" | base64 -d > main.c && cc -O2 -o prog main.c`,
		run:   `exec ./prog`,
	},
	"cpp": {
		image: "gcc:13",
		build: `printf '%s' "$SRC_B64" | base64 -d > main.cpp && g++ -O2 -o prog main.cpp`,
		run:   `exec ./prog`,
	},
	"javascript": {
		image: "node:24-slim",
		build: `printf '%s' "$SRC_B64" | base64 -d > main.js`,
		run:   `exec node main.js`,
	},
	"typescript": {
		// Node 24 strips TypeScript types natively — no separate compile step.
		image: "node:24-slim",
		build: `printf '%s' "$SRC_B64" | base64 -d > main.ts`,
		run:   `exec node main.ts`,
	},
}

func SupportedLanguages() []string {
	out := make([]string, 0, len(langs))
	for k := range langs {
		out = append(out, k)
	}
	return out
}

// complexityImage carries valgrind (callgrind + massif). Built on the host from
// backend/judge-image. Only deterministic, non-JIT runtimes are measured.
const complexityImage = "smallo-judge"

// Compiled at -O0 on purpose: complexity is about the algorithm as written, and
// -O2 strength-reduction can collapse a naive loop (e.g. a sum loop → closed
// form), masking the true asymptotic class. Real algorithms have the same class
// either way; -O0 just preserves the loop structure we want to measure.
var complexityRun = map[string]struct{ build, run string }{
	"python": {build: `printf '%s' "$SRC_B64" | base64 -d > main.py`, run: `python3 main.py`},
	"c":      {build: `printf '%s' "$SRC_B64" | base64 -d > main.c && gcc -O0 -o prog main.c`, run: `./prog`},
	"cpp":    {build: `printf '%s' "$SRC_B64" | base64 -d > main.cpp && g++ -O0 -o prog main.cpp`, run: `./prog`},
}

// ComplexitySupported reports whether a language gets complexity scoring. JS/TS
// run on V8 (JIT + GC) so their instruction counts are too noisy to trust.
func ComplexitySupported(lang string) bool {
	_, ok := complexityRun[lang]
	return ok
}

// MeasureResult is one deterministic complexity measurement for a single input.
type MeasureResult struct {
	InstrCount int64 // retired instructions (callgrind)
	PeakHeapKB int64 // peak heap (massif)
}

// Measure runs the submission under callgrind (instruction count) and massif
// (peak heap) for one input, in the valgrind-enabled sandbox. Same isolation as
// Run, but with looser memory/time because valgrind is ~10–50× slower.
func Measure(ctx context.Context, spec Spec) (MeasureResult, error) {
	cr, ok := complexityRun[spec.Language]
	if !ok {
		return MeasureResult{}, fmt.Errorf("complexity not supported for %q", spec.Language)
	}
	lim := spec.Limits
	if lim.Wall == 0 {
		lim = Limits{Wall: 90 * time.Second, MemoryKB: 2 * 1024 * 1024, Pids: 256, CPUs: "1.0"}
	}
	wallSec := int(lim.Wall.Seconds())
	if wallSec < 1 {
		wallSec = 1
	}
	srcB64 := base64.StdEncoding.EncodeToString([]byte(spec.Source))

	// Compile under a timeout (build via env so quoting is safe), capture stdin
	// to a file, then run callgrind and massif against it. A failed compile emits
	// "0 0" so the caller treats it as unmeasurable.
	script := fmt.Sprintf(`build=$(printf %%s "$BUILD_B64" | base64 -d)
timeout -s KILL %ds sh -c "$build" 2>/dev/null || { echo "0 0"; exit 0; }
cat > in
timeout -s KILL %ds valgrind --tool=callgrind --callgrind-out-file=cg --quiet %s < in >/dev/null 2>&1
IR=$(grep '^summary:' cg | cut -d' ' -f2)
timeout -s KILL %ds valgrind --tool=massif --massif-out-file=ms --quiet %s < in >/dev/null 2>&1
PEAK=$(grep 'mem_heap_B=' ms | cut -d= -f2 | sort -n | tail -1)
echo "$IR $PEAK"`, buildTimeoutSec, wallSec, cr.run, wallSec, cr.run)

	args := []string{
		"run", "--rm", "-i",
		"--network", "none",
		"--cap-drop", "ALL",
		"--security-opt", "no-new-privileges",
		"--user", "65534:65534",
		"--pids-limit", fmt.Sprintf("%d", lim.Pids),
		"--memory", fmt.Sprintf("%dk", lim.MemoryKB),
		"--cpus", lim.CPUs,
		"--tmpfs", "/sandbox:exec,size=256m,mode=0777",
		"-w", "/sandbox",
		"-e", "TMPDIR=/sandbox",
		"-e", "HOME=/sandbox",
		"-e", "SRC_B64=" + srcB64,
		"-e", "BUILD_B64=" + base64.StdEncoding.EncodeToString([]byte(cr.build)),
		complexityImage, "sh", "-c", script,
	}

	runCtx, cancel := context.WithTimeout(ctx, lim.Wall*3+60*time.Second)
	defer cancel()

	cmd := exec.CommandContext(runCtx, "docker", args...)
	cmd.Stdin = strings.NewReader(spec.Stdin)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return MeasureResult{}, fmt.Errorf("measure exec: %w (stderr: %s)", err, strings.TrimSpace(stderr.String()))
	}

	var ir, peakBytes int64
	if _, err := fmt.Sscanf(strings.TrimSpace(stdout.String()), "%d %d", &ir, &peakBytes); err != nil {
		return MeasureResult{}, fmt.Errorf("parse measurement %q: %w", strings.TrimSpace(stdout.String()), err)
	}
	if ir <= 0 {
		return MeasureResult{}, fmt.Errorf("no instruction count (compile/run failed)")
	}
	return MeasureResult{InstrCount: ir, PeakHeapKB: peakBytes / 1024}, nil
}

// Run executes one compile+run cycle. A non-nil error means the harness itself
// failed (e.g. docker missing); a failed *submission* (wrong exit, timeout,
// compile error) is reported via Result, not error.
func Run(ctx context.Context, spec Spec) (Result, error) {
	l, ok := langs[spec.Language]
	if !ok {
		return Result{}, fmt.Errorf("unsupported language %q", spec.Language)
	}
	lim := spec.Limits
	if lim.Wall == 0 {
		lim = defaultLimits()
	}

	srcB64 := base64.StdEncoding.EncodeToString([]byte(spec.Source))
	wallSec := int(lim.Wall.Seconds())
	if wallSec < 1 {
		wallSec = 1
	}
	// Build then hard-kill the run at the wall limit. Exit 124/137 => timed out.
	script := fmt.Sprintf("%s && timeout -s KILL %ds sh -c '%s'", l.build, wallSec, l.run)

	args := []string{
		"run", "--rm", "-i",
		"--network", "none",
		"--cap-drop", "ALL",
		"--security-opt", "no-new-privileges",
		"--pids-limit", fmt.Sprintf("%d", lim.Pids),
		"--memory", fmt.Sprintf("%dk", lim.MemoryKB),
		"--memory-swap", fmt.Sprintf("%dk", lim.MemoryKB),
		"--cpus", lim.CPUs,
		"--tmpfs", "/sandbox:exec,size=64m,mode=0777",
		"-w", "/sandbox",
		"-e", "SRC_B64=" + srcB64,
		l.image, "sh", "-c", script,
	}

	// Outer guard so a wedged docker CLI can't hang the worker forever.
	runCtx, cancel := context.WithTimeout(ctx, lim.Wall+30*time.Second)
	defer cancel()

	cmd := exec.CommandContext(runCtx, "docker", args...)
	cmd.Stdin = strings.NewReader(spec.Stdin)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	start := time.Now()
	err := cmd.Run()
	wallMs := int(time.Since(start).Milliseconds())

	res := Result{Stdout: stdout.String(), Stderr: stderr.String(), WallMs: wallMs}
	if err == nil {
		res.ExitCode = 0
		return res, nil
	}
	if exitErr, ok := err.(*exec.ExitError); ok {
		res.ExitCode = exitErr.ExitCode()
		if res.ExitCode == 137 || res.ExitCode == 124 {
			res.TimedOut = true
		}
		return res, nil
	}
	// docker binary missing / daemon down — a harness failure.
	return res, fmt.Errorf("docker exec failed: %w", err)
}

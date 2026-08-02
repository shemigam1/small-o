package api

import (
	"sync"
	"time"
)

// loginThrottle defends against password brute force. Because every request
// reaches the API through the Next.js proxy (so they all share one source IP),
// per-IP limiting is useless here — we throttle per *email* instead: after
// maxFail consecutive failures, that account is locked for lockDur.
type loginThrottle struct {
	mu      sync.Mutex
	state   map[string]*attemptState
	maxFail int
	lockDur time.Duration
}

type attemptState struct {
	fails       int
	lockedUntil time.Time
}

func newLoginThrottle() *loginThrottle {
	return &loginThrottle{
		state:   make(map[string]*attemptState),
		maxFail: 5,
		lockDur: time.Minute,
	}
}

// locked reports whether the account is currently locked and for how long.
func (t *loginThrottle) locked(email string) (bool, time.Duration) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if st := t.state[email]; st != nil && time.Now().Before(st.lockedUntil) {
		return true, time.Until(st.lockedUntil)
	}
	return false, 0
}

func (t *loginThrottle) fail(email string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	st := t.state[email]
	if st == nil {
		st = &attemptState{}
		t.state[email] = st
	}
	st.fails++
	if st.fails >= t.maxFail {
		st.lockedUntil = time.Now().Add(t.lockDur)
		st.fails = 0
	}
}

func (t *loginThrottle) reset(email string) {
	t.mu.Lock()
	delete(t.state, email)
	t.mu.Unlock()
}

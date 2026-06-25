package api

import (
	"encoding/json"
	"net/http"
	"time"
)

type leaderboardEntry struct {
	Rank        int     `json:"rank"`
	UserID      string  `json:"user_id"`
	Name        string  `json:"name"`
	Score       float64 `json:"score"`
	Solved      int     `json:"solved"`
	LastSolveAt *string `json:"last_solve_at"`
}

type leaderboardResponse struct {
	TotalProblems int                `json:"total_problems"`
	Entries       []leaderboardEntry `json:"entries"`
}

func (s *Server) handleLeaderboard(w http.ResponseWriter, r *http.Request) {
	// Serve a recent snapshot if one is still warm.
	s.lbMu.Lock()
	if s.lbData != nil && time.Now().Before(s.lbExpiry) {
		data := s.lbData
		s.lbMu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Write(data)
		return
	}
	s.lbMu.Unlock()

	rows, err := s.q.Leaderboard(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	total, err := s.q.CountOpenProblems(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}

	entries := make([]leaderboardEntry, len(rows))
	for i, row := range rows {
		var last *string
		if row.LastSolveAt.Valid {
			ts := row.LastSolveAt.Time.UTC().Format(time.RFC3339)
			last = &ts
		}
		entries[i] = leaderboardEntry{
			Rank:        i + 1,
			UserID:      row.UserID.String(),
			Name:        row.Name,
			Score:       row.Score,
			Solved:      int(row.Solved),
			LastSolveAt: last,
		}
	}

	data, err := json.Marshal(leaderboardResponse{
		TotalProblems: int(total),
		Entries:       entries,
	})
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "encode error")
		return
	}
	s.lbMu.Lock()
	s.lbData = data
	s.lbExpiry = time.Now().Add(leaderboardCacheTTL)
	s.lbMu.Unlock()

	w.Header().Set("Content-Type", "application/json")
	w.Write(data)
}

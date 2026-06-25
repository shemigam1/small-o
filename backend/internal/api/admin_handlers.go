package api

import (
	"net/http"

	"github.com/shemigam1/small-o/backend/internal/tasks"
)

type queueStat struct {
	Queue     string `json:"queue"`
	Pending   int    `json:"pending"`
	Active    int    `json:"active"`
	Retry     int    `json:"retry"`
	Processed int    `json:"processed"`
	Failed    int    `json:"failed"`
}

// handleQueueStats gives admins live grading-pipeline visibility (queue depth,
// in-flight work, throughput) — the view that matters on event day.
func (s *Server) handleQueueStats(w http.ResponseWriter, r *http.Request) {
	out := make([]queueStat, 0, 2)
	for _, name := range []string{tasks.QueueCorrectness, tasks.QueueComplexity} {
		info, err := s.inspector.GetQueueInfo(name)
		if err != nil {
			out = append(out, queueStat{Queue: name})
			continue
		}
		out = append(out, queueStat{
			Queue:     name,
			Pending:   info.Pending,
			Active:    info.Active,
			Retry:     info.Retry,
			Processed: info.Processed,
			Failed:    info.Failed,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleListSubmissions(w http.ResponseWriter, r *http.Request) {
	rows, err := s.q.ListRecentSubmissions(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

func (s *Server) handleListParticipants(w http.ResponseWriter, r *http.Request) {
	rows, err := s.q.ListParticipants(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

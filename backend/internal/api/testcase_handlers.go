package api

import (
	"net/http"

	"github.com/shemigam1/small-o/backend/internal/store"
)

func (s *Server) handleAddTestcase(w http.ResponseWriter, r *http.Request) {
	problemID, ok := parseID(w, r)
	if !ok {
		return
	}
	var in struct {
		Stdin          string `json:"stdin"`
		ExpectedStdout string `json:"expected_stdout"`
		Weight         int32  `json:"weight"`
		Hidden         bool   `json:"hidden"`
		Ord            int32  `json:"ord"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	if in.Weight <= 0 {
		in.Weight = 1
	}
	tc, err := s.q.CreateTestcase(r.Context(), store.CreateTestcaseParams{
		ProblemID:      problemID,
		Stdin:          in.Stdin,
		ExpectedStdout: in.ExpectedStdout,
		Weight:         in.Weight,
		Hidden:         in.Hidden,
		Ord:            in.Ord,
	})
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "could not create testcase")
		return
	}
	writeJSON(w, http.StatusCreated, tc)
}

func (s *Server) handleListTestcases(w http.ResponseWriter, r *http.Request) {
	problemID, ok := parseID(w, r)
	if !ok {
		return
	}
	tcs, err := s.q.ListTestcasesByProblem(r.Context(), problemID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, tcs)
}

func (s *Server) handleAddScalingCase(w http.ResponseWriter, r *http.Request) {
	problemID, ok := parseID(w, r)
	if !ok {
		return
	}
	var in struct {
		N              int32  `json:"n"`
		Stdin          string `json:"stdin"`
		ExpectedStdout string `json:"expected_stdout"`
		Ord            int32  `json:"ord"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	if in.N <= 0 {
		writeErr(w, http.StatusBadRequest, "n must be positive")
		return
	}
	sc, err := s.q.CreateScalingCase(r.Context(), store.CreateScalingCaseParams{
		ProblemID:      problemID,
		N:              in.N,
		Stdin:          in.Stdin,
		ExpectedStdout: in.ExpectedStdout,
		Ord:            in.Ord,
	})
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "could not create scaling case")
		return
	}
	writeJSON(w, http.StatusCreated, sc)
}

func (s *Server) handleListScalingCases(w http.ResponseWriter, r *http.Request) {
	problemID, ok := parseID(w, r)
	if !ok {
		return
	}
	scs, err := s.q.ListScalingCasesByProblem(r.Context(), problemID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	writeJSON(w, http.StatusOK, scs)
}

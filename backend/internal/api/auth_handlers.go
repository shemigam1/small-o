package api

import (
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/shemigam1/small-o/backend/internal/auth"
	"github.com/shemigam1/small-o/backend/internal/store"
)

type authResponse struct {
	Token string  `json:"token"`
	User  userDTO `json:"user"`
}

type userDTO struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Email   string `json:"email"`
	IsAdmin bool   `json:"is_admin"`
}

func toUserDTO(u store.User) userDTO {
	return userDTO{ID: u.ID.String(), Name: u.Name, Email: u.Email, IsAdmin: u.IsAdmin}
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	if in.Name == "" || in.Email == "" || len(in.Password) < 8 {
		writeErr(w, http.StatusBadRequest, "name, email, and password (min 8 chars) required")
		return
	}

	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "could not hash password")
		return
	}

	// Bootstrap: the very first registered user becomes the admin.
	count, err := s.q.CountUsers(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	isAdmin := count == 0

	u, err := s.q.CreateUser(r.Context(), store.CreateUserParams{
		Name: in.Name, Email: in.Email, PasswordHash: hash, IsAdmin: isAdmin,
	})
	if err != nil {
		if isUniqueViolation(err) {
			writeErr(w, http.StatusConflict, "email already registered")
			return
		}
		writeErr(w, http.StatusInternalServerError, "could not create user")
		return
	}

	s.issueAndRespond(w, u)
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))

	if locked, wait := s.loginThrottle.locked(in.Email); locked {
		writeErr(w, http.StatusTooManyRequests,
			fmt.Sprintf("too many attempts — try again in %ds", int(wait.Seconds())+1))
		return
	}

	u, err := s.q.GetUserByEmail(r.Context(), in.Email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			s.loginThrottle.fail(in.Email)
			writeErr(w, http.StatusUnauthorized, "invalid credentials")
			return
		}
		writeErr(w, http.StatusInternalServerError, "db error")
		return
	}
	if !auth.CheckPassword(u.PasswordHash, in.Password) {
		s.loginThrottle.fail(in.Email)
		writeErr(w, http.StatusUnauthorized, "invalid credentials")
		return
	}
	s.loginThrottle.reset(in.Email)
	s.issueAndRespond(w, u)
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	c := claimsFrom(r.Context())
	u, err := s.q.GetUserByID(r.Context(), c.UserID)
	if err != nil {
		writeErr(w, http.StatusNotFound, "user not found")
		return
	}
	writeJSON(w, http.StatusOK, toUserDTO(u))
}

func (s *Server) issueAndRespond(w http.ResponseWriter, u store.User) {
	token, err := s.issuer.Issue(u.ID, u.IsAdmin)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "could not issue token")
		return
	}
	writeJSON(w, http.StatusOK, authResponse{Token: token, User: toUserDTO(u)})
}

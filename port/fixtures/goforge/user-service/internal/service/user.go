package service

import (
	"context"
	"fmt"
)

type User struct {
	ID   int64
	Name string
}

type UserService struct {
	Users map[int64]User
}

// GetUser returns a user by ID.
func (s *UserService) GetUser(ctx context.Context, id int64) (*User, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	user, ok := s.Users[id]
	if !ok {
		return nil, fmt.Errorf("user %d not found", id)
	}
	return &user, nil
}

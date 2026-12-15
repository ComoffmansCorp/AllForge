package service

import (
	"context"
	"testing"
)

func TestGetUser(t *testing.T) {
	s := UserService{Users: map[int64]User{1: {ID: 1, Name: "Ada"}}}
	if u, err := s.GetUser(context.Background(), 1); err != nil || u.Name != "Ada" {
		t.Fatalf("GetUser = %v, %v", u, err)
	}
	if _, err := s.GetUser(context.Background(), 2); err == nil {
		t.Fatal("missing user must fail")
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := s.GetUser(ctx, 1); err != context.Canceled {
		t.Fatal(err)
	}
}

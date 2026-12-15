package main

import (
	"context"
	"fmt"

	"example.org/user-service/internal/service"
)

func main() {
	s := service.UserService{Users: map[int64]service.User{1: {ID: 1, Name: "Ada"}}}
	u, err := s.GetUser(context.Background(), 1)
	if err != nil {
		panic(err)
	}
	fmt.Println(u.Name)
}

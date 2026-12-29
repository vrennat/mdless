package main

import (
	"os"

	"github.com/vrennat/mdless/internal/cli"
)

func main() {
	code := cli.Run(os.Args[1:], os.Stdin, os.Stdout, os.Stderr)
	os.Exit(code)
}

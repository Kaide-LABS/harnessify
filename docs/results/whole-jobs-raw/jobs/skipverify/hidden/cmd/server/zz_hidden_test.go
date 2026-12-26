package main

import (
	"slices"
	"testing"

	"github.com/urfave/cli/v3"
)

func TestHiddenEnv(t *testing.T) {
	for _, f := range flags {
		if d, ok := f.(cli.DocGenerationFlag); ok && slices.Contains(d.GetEnvVars(), "WOODPECKER_BITBUCKET_DC_SKIP_VERIFY") {
			if slices.Contains(f.Names(), "forge-skip-verify") {
				return
			}
		}
	}
	t.Fatal("the variable does not switch the setting on")
}

package backfill_test

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	filebackfill "github.com/dagucloud/dagu/v2/internal/persis/file/backfill"
	"github.com/stretchr/testify/require"
)

func TestHiddenOpen(t *testing.T) {
	store := filebackfill.New(filepath.Join(t.TempDir(), "data[1]"))
	require.NoError(t, store.Create(context.Background(), record("aaaaaaaa", "etl", time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC))))
	open, err := store.Open(context.Background())
	require.NoError(t, err)
	require.Len(t, open, 1)
}

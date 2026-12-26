package dagrun

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/dagucloud/dagu/v2/internal/ir"
	"github.com/dagucloud/dagu/v2/internal/persis"
	"github.com/stretchr/testify/require"
)

func TestHiddenIsEmpty(t *testing.T) { hidden(t, true) }
func TestHiddenInRange(t *testing.T) { hidden(t, false) }

func hidden(t *testing.T, empty bool) {
	dir := filepath.Join(t.TempDir(), "data[1]")
	store := NewStore(dir)
	repo := persis.NewDAGRunRepository(store, NewWorkDirStore(filepath.Join(dir, ".work"), dir),
		persis.DAGRunRepositoryOptions{Location: time.Local})
	ctx := t.Context()
	dag := &ir.DAG{Name: "approval"}
	attempt, err := repo.CreateAttempt(ctx, dag, time.Now(), "run-1", persis.DAGRunCreateAttemptOptions{})
	require.NoError(t, err)
	require.NoError(t, attempt.Open(ctx))
	require.NoError(t, attempt.Write(ctx, ir.DAGRunStatus{Name: dag.Name, DAGRunID: "run-1", Status: ir.Waiting}))
	require.NoError(t, attempt.Close(ctx))
	root := store.dataRoot(dag.Name)
	if empty {
		require.False(t, root.IsEmpty())
		return
	}
	now := time.Now()
	runs := root.listDAGRunsInRange(ctx, persis.NewUTC(now.Add(-24*time.Hour)), persis.NewUTC(now.Add(24*time.Hour)), nil)
	require.Len(t, runs, 1)
}

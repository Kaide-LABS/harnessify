package file_test

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/dagucloud/dagu/v2/internal/cmn/config"
	"github.com/dagucloud/dagu/v2/internal/ir"
	"github.com/dagucloud/dagu/v2/internal/persis"
	persisfile "github.com/dagucloud/dagu/v2/internal/persis/file"
	filedagrun "github.com/dagucloud/dagu/v2/internal/persis/file/dagrun"
	"github.com/stretchr/testify/require"
)

func TestHiddenRunPaths(t *testing.T) {
	root := filepath.Join(t.TempDir(), "data[1]")
	dir := filepath.Join(root, "dag-runs")
	ctx := t.Context()
	repo := persis.NewDAGRunRepository(filedagrun.NewStore(dir), filedagrun.NewWorkDirStore(filepath.Join(root, ".work"), dir),
		persis.DAGRunRepositoryOptions{Location: time.Local})
	dag := &ir.DAG{Name: "approval"}
	attempt, err := repo.CreateAttempt(ctx, dag, time.Now(), "run-1", persis.DAGRunCreateAttemptOptions{})
	require.NoError(t, err)
	require.NoError(t, attempt.Open(ctx))
	require.NoError(t, attempt.Write(ctx, ir.DAGRunStatus{Name: dag.Name, DAGRunID: "run-1", Status: ir.Succeeded}))
	require.NoError(t, attempt.Close(ctx))
	of := func(base string) config.NamespacePaths {
		return config.NamespacePaths{DAGRunsDir: filepath.Join(base, "dag-runs"), LogDir: filepath.Join(base, "logs"), ArtifactDir: filepath.Join(base, "artifacts")}
	}
	paths, err := persisfile.DAGRunPaths(ctx, &config.Config{}, of(root), dag.Name, func([]string) (config.NamespacePaths, bool) { return of(filepath.Join(root, "other")), true })
	require.NoError(t, err)
	require.NotEmpty(t, paths)
}

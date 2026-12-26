package browser

import (
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestHiddenUpload(t *testing.T) {
	root := t.TempDir()
	for _, dir := range []string{filepath.Join(root, "data[1]"), filepath.Join(root, "plain")} {
		paths := writeFiles(t, dir, "invoices/b.pdf", "invoices/a.pdf", "invoices/notes.txt")
		for _, pattern := range []string{"invoices/*.pdf", "inv*/[ab].pdf"} {
			files, err := resolveUploadFiles([]string{pattern}, dir)
			require.NoError(t, err)
			require.Len(t, files, 2)
			require.Equal(t, paths[1], files[0].Path)
			require.Equal(t, paths[0], files[1].Path)
		}
	}
}

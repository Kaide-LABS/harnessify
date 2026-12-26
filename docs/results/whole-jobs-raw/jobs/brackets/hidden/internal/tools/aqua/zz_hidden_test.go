package aqua

import (
	"os"
	"path/filepath"
	"testing"

	aquainstallpackage "github.com/aquaproj/aqua/v2/pkg/installpackage"
	aquaruntime "github.com/aquaproj/aqua/v2/pkg/runtime"
	"github.com/stretchr/testify/require"
)

func TestHiddenProxyReady(t *testing.T) {
	rootDir := filepath.Join(t.TempDir(), "data[1]")
	proxyDir := filepath.Join(rootDir, "internal", "pkgs", "github_release", "github.com", "aquaproj", "aqua-proxy", aquainstallpackage.ProxyVersion, "asset")
	require.NoError(t, os.MkdirAll(proxyDir, 0o750))
	require.NoError(t, os.WriteFile(filepath.Join(proxyDir, "aqua-proxy.exe"), nil, 0o600))
	require.True(t, aquaProxyReady(rootDir, &aquaruntime.Runtime{GOOS: "windows", GOARCH: "amd64"}))
}

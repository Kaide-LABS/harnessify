package setup

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"go.woodpecker-ci.org/woodpecker/v3/server/forge"
	forge_types "go.woodpecker-ci.org/woodpecker/v3/server/forge/types"
	"go.woodpecker-ci.org/woodpecker/v3/server/model"
)

func TestHiddenSkipVerify(t *testing.T) {
	give := func(w http.ResponseWriter, v any) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(v)
	}
	s := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/rest/oauth2/latest/token":
			token := "initial"
			if r.FormValue("grant_type") == "refresh_token" {
				token = "renewed"
			}
			give(w, map[string]string{"access_token": token, "refresh_token": "refresh", "token_type": "Bearer"})
		case "/plugins/servlet/applinks/whoami":
			_, _ = w.Write([]byte("alice"))
		case "/rest/api/latest/users/alice":
			give(w, map[string]any{"id": 1, "slug": "alice", "name": "alice", "emailAddress": "a@example.com"})
		case "/rest/api/latest/projects/P/repos/r":
			give(w, map[string]any{"id": 7, "slug": "r", "name": "r", "project": map[string]any{"key": "P"}})
		default:
			give(w, map[string]any{"isLastPage": true, "values": []any{}})
		}
	}))
	defer s.Close()
	make := func(skip bool) forge.Forge {
		f, err := Forge(&model.Forge{
			ID: 1, Type: model.ForgeTypeBitbucketDatacenter, URL: s.URL, OAuthClientID: "id", OAuthClientSecret: "secret", SkipVerify: skip,
			AdditionalOptions: map[string]any{"git-username": "git", "git-password": "password", "oauth-enable-project-admin-scope": false},
		})
		require.NoError(t, err)
		return f
	}
	req := &forge_types.OAuthRequest{Code: "code"}

	strict := make(false)
	_, _, err := strict.Login(t.Context(), req)
	require.ErrorContains(t, err, "certificate")
	_, err = strict.(forge.Refresher).Refresh(t.Context(), &model.User{RefreshToken: "refresh"})
	require.ErrorContains(t, err, "certificate")
	_, err = strict.Teams(t.Context(), &model.User{AccessToken: "initial"}, &model.ListOptions{Page: 1, PerPage: 10})
	require.ErrorContains(t, err, "certificate")

	loose := make(true)
	user, _, err := loose.Login(t.Context(), req)
	require.NoError(t, err)
	assert.Equal(t, "alice", user.Login)
	ok, err := loose.(forge.Refresher).Refresh(t.Context(), user)
	require.NoError(t, err)
	assert.True(t, ok)
	assert.Equal(t, "renewed", user.AccessToken)
	_, err = loose.Teams(t.Context(), user, &model.ListOptions{Page: 1, PerPage: 10})
	require.NoError(t, err)

	// nothing else may stop checking
	c := &http.Client{}
	_, err = c.Get(s.URL) //nolint
	require.ErrorContains(t, err, "certificate")
}

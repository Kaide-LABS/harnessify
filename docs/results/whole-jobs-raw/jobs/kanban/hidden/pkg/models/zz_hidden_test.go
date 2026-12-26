package models

import (
	"testing"

	"code.vikunja.io/api/pkg/db"
	"code.vikunja.io/api/pkg/user"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestHiddenKanban(t *testing.T) {
	t.Run("filter mode task in several buckets has details in each", func(t *testing.T) {
		db.LoadAndAssertFixtures(t)
		s := db.NewSession()
		defer s.Close()

		testuser := &user.User{ID: 1}
		view := &ProjectView{
			ID:                      4,
			ProjectID:               1,
			Title:                   "Kanban",
			ViewKind:                ProjectViewKindKanban,
			BucketConfigurationMode: BucketConfigurationModeFilter,
			BucketConfiguration: []*ProjectViewBucketConfiguration{
				{Title: "Label 4", Filter: &TaskCollection{Filter: "labels in 4"}},
				{Title: "Label 4 again", Filter: &TaskCollection{Filter: "labels in 4"}},
			},
		}
		require.NoError(t, view.Update(s, testuser))

		// Buckets are iterated in map order, so repeat to hit every order.
		for range 10 {
			b := &TaskCollection{
				ProjectViewID: 4,
				ProjectID:     1,
			}
			result, _, _, err := b.ReadAll(s, testuser, "", -1, 0)
			require.NoError(t, err)

			buckets := result.([]*Bucket)
			require.Len(t, buckets, 2)
			for _, bucket := range buckets {
				var found bool
				for _, task := range bucket.Tasks {
					if task.ID != 1 {
						continue
					}
					found = true
					assert.Equal(t, bucket.ID, task.BucketID)
					require.Len(t, task.Labels, 1, "bucket %s", bucket.Title)
					assert.Equal(t, int64(4), task.Labels[0].ID)
				}
				assert.True(t, found, "task 1 missing in bucket %s", bucket.Title)
			}
		}
	})
}

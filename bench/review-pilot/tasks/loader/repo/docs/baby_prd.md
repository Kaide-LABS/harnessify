# Problem statement

Several parts of a service ask for the same remote resources (user profiles, feature flags) at nearly the same moment. Each
lookup is slow and rate-limited. A small cache wrapper should make sure a resource is fetched once, however many callers ask for it.

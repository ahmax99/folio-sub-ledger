// SigV4 takes the Authorization header, so SSR calls carry the Cognito ID token here.
export const ID_TOKEN_HEADER = 'x-id-token'

// One day, so a deleted photo leaves browser caches soon; not immutable for the same reason.
export const IMAGE_CACHE_CONTROL = 'public, max-age=86400'

// The active firm travels per request, never in a cookie, so two tabs can work in two firms.
export const ORG_ID_HEADER = 'x-org-id'

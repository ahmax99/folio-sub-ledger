// SigV4 takes the Authorization header, so SSR calls carry the Cognito ID token here.
export const ID_TOKEN_HEADER = 'x-id-token'

export const IMAGE_CACHE_MAX_AGE = 31_536_000 // 1 year

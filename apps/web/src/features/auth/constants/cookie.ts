export const SESSION_COOKIE_NAME = 'auth_session'
export const PKCE_COOKIE_NAME = 'auth_pkce'

const BASE_COOKIE_OPTIONS = {
  secure: process.env.NODE_ENV === 'production',
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/'
}

export const SESSION_COOKIE_OPTIONS = {
  ...BASE_COOKIE_OPTIONS,
  maxAge: 60 * 60 * 24 * 30 // 30 days
}

export const PKCE_COOKIE_OPTIONS = {
  ...BASE_COOKIE_OPTIONS,
  maxAge: 60 * 10 // 10 minutes — abandoned login flows self-expire
}

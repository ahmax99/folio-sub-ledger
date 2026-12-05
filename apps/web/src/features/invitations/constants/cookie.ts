// Long enough for a sign-up that waits on email verification.
export const INVITATION_COOKIE_OPTIONS = {
  secure: process.env.NODE_ENV === 'production',
  httpOnly: true,
  sameSite: 'lax' as const,
  maxAge: 60 * 60,
  path: '/'
}

// Firm pages carry the active firm in the URL; it is never kept in a cookie.
export const PROTECTED_ROUTES = {
  FIRMS: '/firms',
  FIRM_HOME: '/firms/$orgId',
  FIRM_MEMBERS: '/firms/$orgId/members',
  FIRM_PORTFOLIOS: '/firms/$orgId/portfolios',
  FIRM_PORTFOLIO: '/firms/$orgId/portfolios/$portfolioId',
  FIRM_ACCOUNT: '/firms/$orgId/account',
  FIRM_ACCOUNT_EDIT: '/firms/$orgId/account/edit',
  ORGANIZATION_SETUP: '/setup'
} as const

// What the edge guard matches: every protected route starts with one of these.
export const PROTECTED_PREFIXES = [
  PROTECTED_ROUTES.FIRMS,
  PROTECTED_ROUTES.ORGANIZATION_SETUP
] as const

export const PUBLIC_ROUTES = {
  HOME: '/',
  CONTACT_US: '/contact',
  INVITATION_ACCEPT: '/invitations/accept'
} as const

export const PUBLIC_AUTH_ROUTES = {
  LOGIN: '/auth/login'
} as const

// Paths on the Cognito managed-login domain.
export const COGNITO_ROUTES = {
  // Takes the same parameters as /oauth2/authorize.
  SIGN_UP: '/signup',
  LOGOUT: '/logout'
} as const

// Every file under src/routes/api, so the request metrics can name a route without ever reading the URL.
export const SERVER_ROUTES = {
  API_AUTH_CALLBACK: '/api/auth/callback',
  API_AUTH_LOGIN: '/api/auth/login',
  API_AUTH_LOGOUT: '/api/auth/logout',
  API_CONFIG: '/api/config',
  API_IMAGES: '/api/images'
} as const

// The login page with an error shown, so a failing sign-in stops instead of looping through Cognito.
export const loginErrorPath = (code: string) =>
  `${PUBLIC_AUTH_ROUTES.LOGIN}?error=${encodeURIComponent(code)}`

// The BFF route that starts sign-in (or sign-up) and returns to callbackUrl.
export const loginHref = (
  callbackUrl?: string,
  { signUp = false }: { signUp?: boolean } = {}
) => {
  const params = new URLSearchParams()
  if (callbackUrl) params.set('callbackUrl', callbackUrl)
  if (signUp) params.set('screen', 'signup')
  const query = params.toString()

  return query
    ? `${SERVER_ROUTES.API_AUTH_LOGIN}?${query}`
    : SERVER_ROUTES.API_AUTH_LOGIN
}

export const PROTECTED_ROUTES = {
  ACCOUNT: '/account',
  ACCOUNT_EDIT: '/account/edit',
  ORGANIZATION_HOME: '/organization',
  ORGANIZATION_MEMBERS: '/organization/members',
  ORGANIZATION_SETUP: '/setup'
} as const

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

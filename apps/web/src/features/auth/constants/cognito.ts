// Paths on the Cognito managed-login domain.
export const COGNITO_PATHS = {
  // Takes the same parameters as /oauth2/authorize.
  signUp: '/signup',
  logout: '/logout'
} as const

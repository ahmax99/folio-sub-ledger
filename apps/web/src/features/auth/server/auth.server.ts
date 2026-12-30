import {
  authorizationCodeGrant,
  buildAuthorizationUrl,
  tokenRevocation
} from 'openid-client'

import { env } from '@/config/env.server'
import { logger } from '@/config/logger.server'
import { catchAsyncError } from '@/features/error/utils/catchError'
import { clearInvitationToken } from '@/features/invitations/server/invitationCookie.server'
import {
  COGNITO_ROUTES,
  loginErrorPath,
  PROTECTED_ROUTES,
  PUBLIC_ROUTES
} from '@/lib/routes'

import type { CallbackParams, PKCEData } from '../schemas/auth.schema'
import { generateNonce, generatePKCE, generateState } from '../utils/pkce'
import { safeRelativePath } from '../utils/redirect'

import { getOIDCClient } from './cognito.server'
import {
  destroyPKCESession,
  destroySession,
  getPKCEData,
  getSessionData,
  setPKCEData,
  setSessionData
} from './session.server'
import { listFirmsWithIdToken } from './user.server'

const log = logger.child({ module: 'auth' })

const SESSION_CHECKS = [
  {
    check: (pkce: PKCEData, state: string) => pkce.state !== state,
    message: 'OAuth state mismatch',
    error: 'invalid_state'
  },
  {
    check: (pkce: PKCEData) => !pkce.codeVerifier,
    message: 'OAuth code verifier missing from session',
    error: 'missing_verifier'
  },
  {
    check: (pkce: PKCEData) => !pkce.nonce,
    message: 'OAuth nonce missing from session',
    error: 'missing_nonce'
  }
]

const getValidTokenData = (
  tokens: Awaited<ReturnType<typeof authorizationCodeGrant>>
) => {
  const claims = tokens.claims()
  if (!claims || !tokens.id_token) return null

  return { claims, idToken: tokens.id_token }
}

export const handleLogin = async (
  callbackUrl?: string,
  { signUp = false }: { signUp?: boolean } = {}
) => {
  const { codeVerifier, codeChallenge } = await generatePKCE()
  const state = generateState()
  const nonce = generateNonce()

  await setPKCEData({
    codeVerifier,
    state,
    nonce,
    callbackUrl: safeRelativePath(callbackUrl) ?? PROTECTED_ROUTES.FIRMS
  })

  const config = await getOIDCClient()

  const parameters = {
    redirect_uri: `${env.BASE_URL}/api/auth/callback`,
    scope: 'openid email profile',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
    nonce
  }

  const authUrl = buildAuthorizationUrl(config, parameters)
  if (signUp) authUrl.pathname = COGNITO_ROUTES.SIGN_UP

  log.info({ callbackUrl }, 'Login initiated')

  return { authUrl: authUrl.toString() }
}

const validateSession = (pkce: PKCEData, state: string) => {
  const failed = SESSION_CHECKS.find(({ check }) => check(pkce, state))
  if (failed) {
    log.warn(failed.message)

    return loginErrorPath(failed.error)
  }

  return null
}

export const handleCallback = async (
  currentUrl: URL,
  params: CallbackParams
) => {
  if ('error' in params) {
    log.warn({ error: params.error }, 'OAuth callback returned error')

    return {
      redirectUrl: loginErrorPath(params.error)
    }
  }

  const [pkce, config] = await Promise.all([getPKCEData(), getOIDCClient()])

  const sessionError = validateSession(pkce, params.state)
  if (sessionError) return { redirectUrl: sessionError }

  const grant = await catchAsyncError(
    authorizationCodeGrant(config, currentUrl, {
      expectedState: params.state,
      // validateSession has already refused a missing verifier or nonce.
      ...(pkce.codeVerifier && { pkceCodeVerifier: pkce.codeVerifier }),
      ...(pkce.nonce && { expectedNonce: pkce.nonce })
    })
  )
  if (grant.isErr()) {
    log.warn(
      { error: (grant.error.cause as Error | undefined)?.message },
      'OAuth token exchange failed'
    )

    return { redirectUrl: loginErrorPath('invalid_token') }
  }

  const tokens = grant.value
  const tokenData = getValidTokenData(tokens)
  if (!tokenData) {
    log.warn('OAuth token exchange returned invalid claims or missing id_token')

    return { redirectUrl: loginErrorPath('invalid_token') }
  }

  const { claims, idToken } = tokenData

  // establish the real session before dropping the transient PKCE cookie
  await setSessionData({ refreshToken: tokens.refresh_token })
  await destroyPKCESession()

  const firms = await listFirmsWithIdToken(idToken)

  log.info({ userId: claims.sub }, 'User authenticated successfully')

  // An invitee joins a firm by accepting, so firm setup must not intercept them.
  const isInvitee =
    pkce.callbackUrl?.split('?')[0] === PUBLIC_ROUTES.INVITATION_ACCEPT

  return {
    redirectUrl:
      firms.length > 0 || isInvitee
        ? (pkce.callbackUrl ?? PROTECTED_ROUTES.FIRMS)
        : PROTECTED_ROUTES.ORGANIZATION_SETUP
  }
}

export const handleLogout = async () => {
  const { refreshToken } = await getSessionData()
  // Revoke first so a copied cookie stops working; logout proceeds on failure.
  if (refreshToken) {
    const config = await getOIDCClient()
    await catchAsyncError(tokenRevocation(config, refreshToken)).orTee(() =>
      log.warn('Refresh token revocation failed')
    )
  }

  // A pending invitation must not carry over to whoever uses this browser next.
  await Promise.all([
    destroySession(),
    destroyPKCESession(),
    clearInvitationToken()
  ])

  log.info('User logged out')

  const logoutUrl = new URL(
    COGNITO_ROUTES.LOGOUT,
    `https://${env.COGNITO_DOMAIN}.auth.${env.AWS_REGION}.amazoncognito.com`
  )

  logoutUrl.searchParams.set('client_id', env.COGNITO_CLIENT_ID)
  logoutUrl.searchParams.set('logout_uri', env.BASE_URL)

  return { logoutUrl: logoutUrl.toString() }
}

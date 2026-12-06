import {
  authorizationCodeGrant,
  buildAuthorizationUrl,
  tokenRevocation
} from 'openid-client'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { clearInvitationToken } from '@/features/invitations/server/invitationCookie.server'

import { handleCallback, handleLogin, handleLogout } from '../auth.server'
import {
  destroyPKCESession,
  destroySession,
  getPKCEData,
  getSessionData,
  setPKCEData,
  setSessionData
} from '../session.server'
import { findMeWithIdToken } from '../user.server'

vi.mock('openid-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('openid-client')>()),
  authorizationCodeGrant: vi.fn(),
  tokenRevocation: vi.fn(),
  buildAuthorizationUrl: vi.fn(
    () => new URL('https://auth.example.com/authorize')
  )
}))
vi.mock('../cognito.server', () => ({
  getOIDCClient: vi.fn().mockResolvedValue({})
}))
vi.mock('../user.server', () => ({ findMeWithIdToken: vi.fn() }))
vi.mock('@/features/invitations/server/invitationCookie.server', () => ({
  clearInvitationToken: vi.fn()
}))
vi.mock('../session.server', () => ({
  destroyPKCESession: vi.fn(),
  destroySession: vi.fn(),
  getPKCEData: vi.fn(),
  getSessionData: vi.fn().mockResolvedValue({}),
  setPKCEData: vi.fn(),
  setSessionData: vi.fn()
}))

const pkce = {
  codeVerifier: 'verifier',
  state: 'state-1',
  nonce: 'nonce-1',
  callbackUrl: '/account'
}
const callbackUrl = new URL('http://app.test/api/auth/callback?code=c')

const grantTokens = (overrides: { id_token?: string } = {}) =>
  vi.mocked(authorizationCodeGrant).mockResolvedValue({
    id_token: 'id-1',
    refresh_token: 'refresh-1',
    claims: () => ({ sub: 'sub-1' }),
    ...overrides
  } as never)

describe('handleLogin', () => {
  it('opens Cognito sign-up instead of sign-in when asked', async () => {
    const { authUrl } = await handleLogin('/invitations/accept', {
      signUp: true
    })

    expect(authUrl).toBe('https://auth.example.com/signup')
  })

  it('stores PKCE state and returns the Cognito authorize URL', async () => {
    const { authUrl } = await handleLogin('/account')

    expect(authUrl).toBe('https://auth.example.com/authorize')
    expect(setPKCEData).toHaveBeenCalledWith(
      expect.objectContaining({ callbackUrl: '/account' })
    )
    const [, parameters] = vi.mocked(buildAuthorizationUrl).mock.lastCall ?? []
    const { state, nonce } = vi.mocked(setPKCEData).mock.lastCall?.[0] ?? {}
    expect(parameters).toMatchObject({
      redirect_uri: 'http://app.test/api/auth/callback',
      code_challenge_method: 'S256',
      state,
      nonce
    })
  })

  it('falls back to home for an off-site callback URL', async () => {
    await handleLogin('https://evil.example.com')

    expect(setPKCEData).toHaveBeenCalledWith(
      expect.objectContaining({ callbackUrl: '/' })
    )
  })
})

describe('handleCallback', () => {
  beforeEach(() => {
    vi.mocked(getPKCEData).mockResolvedValue(pkce)
  })

  it.each([
    [{ error: 'access_denied' }, 'access_denied'],
    [{ code: 'c', state: 'other' }, 'invalid_state']
  ])('redirects %j to login with %s', async (params, error) => {
    const { redirectUrl } = await handleCallback(callbackUrl, params)

    expect(redirectUrl).toBe(`/auth/login?error=${error}`)
    expect(authorizationCodeGrant).not.toHaveBeenCalled()
  })

  it('encodes the Cognito error so it cannot add query parameters', async () => {
    const { redirectUrl } = await handleCallback(callbackUrl, {
      error: 'x&callbackUrl=//evil.example.com'
    })

    expect(redirectUrl).toBe(
      '/auth/login?error=x%26callbackUrl%3D%2F%2Fevil.example.com'
    )
  })

  it.each([
    ['codeVerifier', 'missing_verifier'],
    ['nonce', 'missing_nonce']
  ])('redirects to login when the %s is missing', async (field, error) => {
    vi.mocked(getPKCEData).mockResolvedValue({ ...pkce, [field]: undefined })

    const { redirectUrl } = await handleCallback(callbackUrl, {
      code: 'c',
      state: 'state-1'
    })

    expect(redirectUrl).toBe(`/auth/login?error=${error}`)
  })

  it('redirects to login when the token response has no id token', async () => {
    grantTokens({ id_token: undefined })

    const { redirectUrl } = await handleCallback(callbackUrl, {
      code: 'c',
      state: 'state-1'
    })

    expect(redirectUrl).toBe('/auth/login?error=invalid_token')
    expect(setSessionData).not.toHaveBeenCalled()
  })

  it('redirects to login when Cognito rejects the code exchange', async () => {
    vi.mocked(authorizationCodeGrant).mockRejectedValue(
      new Error('invalid_grant')
    )

    const { redirectUrl } = await handleCallback(callbackUrl, {
      code: 'c',
      state: 'state-1'
    })

    expect(redirectUrl).toBe('/auth/login?error=invalid_token')
    expect(setSessionData).not.toHaveBeenCalled()
    expect(destroyPKCESession).not.toHaveBeenCalled()
  })

  it('starts the session, then drops PKCE state and returns to the callback URL', async () => {
    grantTokens()
    vi.mocked(findMeWithIdToken).mockResolvedValue({ id: 'u1' } as never)

    const { redirectUrl } = await handleCallback(callbackUrl, {
      code: 'c',
      state: 'state-1'
    })

    expect(redirectUrl).toBe('/account')
    expect(setSessionData).toHaveBeenCalledWith({ refreshToken: 'refresh-1' })
    expect(vi.mocked(setSessionData).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(destroyPKCESession).mock.invocationCallOrder[0] ?? 0
    )
    expect(findMeWithIdToken).toHaveBeenCalledWith('id-1')
  })

  it('sends a signed-in identity without a firm to setup', async () => {
    grantTokens()
    vi.mocked(findMeWithIdToken).mockResolvedValue(null)

    const { redirectUrl } = await handleCallback(callbackUrl, {
      code: 'c',
      state: 'state-1'
    })

    expect(redirectUrl).toBe('/setup')
  })

  it('sends an identity without a firm back to the invitation, not setup', async () => {
    grantTokens()
    vi.mocked(getPKCEData).mockResolvedValue({
      ...pkce,
      callbackUrl: '/invitations/accept'
    })
    vi.mocked(findMeWithIdToken).mockResolvedValue(null)

    const { redirectUrl } = await handleCallback(callbackUrl, {
      code: 'c',
      state: 'state-1'
    })

    expect(redirectUrl).toBe('/invitations/accept')
  })
})

describe('handleLogout', () => {
  it('revokes the refresh token before clearing the cookies', async () => {
    vi.mocked(getSessionData).mockResolvedValue({ refreshToken: 'refresh-1' })
    vi.mocked(tokenRevocation).mockResolvedValue(undefined)

    await handleLogout()

    expect(tokenRevocation).toHaveBeenCalledWith({}, 'refresh-1')
    expect(vi.mocked(tokenRevocation).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(destroySession).mock.invocationCallOrder[0] ?? 0
    )
  })

  it('clears a pending invitation cookie too', async () => {
    vi.mocked(getSessionData).mockResolvedValue({ refreshToken: undefined })

    await handleLogout()

    expect(clearInvitationToken).toHaveBeenCalled()
  })

  it('still clears the cookies when revocation fails', async () => {
    vi.mocked(getSessionData).mockResolvedValue({ refreshToken: 'refresh-1' })
    vi.mocked(tokenRevocation).mockRejectedValue(new Error('network'))

    await handleLogout()

    expect(destroySession).toHaveBeenCalledOnce()
    expect(destroyPKCESession).toHaveBeenCalledOnce()
  })

  it('clears both cookies and returns the Cognito logout URL', async () => {
    vi.mocked(getSessionData).mockResolvedValue({ refreshToken: undefined })

    const { logoutUrl } = await handleLogout()

    expect(tokenRevocation).not.toHaveBeenCalled()

    expect(destroySession).toHaveBeenCalledOnce()
    expect(destroyPKCESession).toHaveBeenCalledOnce()
    expect(logoutUrl).toBe(
      'https://test-domain.auth.ap-northeast-1.amazoncognito.com/logout?client_id=test-client&logout_uri=http%3A%2F%2Fapp.test'
    )
  })
})

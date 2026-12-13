import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import {
  destroyPKCESession,
  destroySession,
  getPKCEData,
  getSessionData,
  setPKCEData,
  setSessionData
} from '../session.server'

const jar = vi.hoisted(() => new Map<string, string>())
const options = vi.hoisted(() => new Map<string, unknown>())

vi.mock('@tanstack/react-start/server', () => ({
  getCookie: (name: string) => jar.get(name),
  getCookies: () => Object.fromEntries(jar),
  setCookie: (name: string, value: string, cookieOptions: unknown) => {
    options.set(name, cookieOptions)

    return value ? jar.set(name, value) : jar.delete(name)
  }
}))

beforeEach(() => {
  jar.clear()
  options.clear()
})

// The names stay literal here: a deployed cookie's name is a contract.
describe('cookie options', () => {
  it('writes auth_session with a 30-day maxAge, HttpOnly, SameSite=Lax, path /', async () => {
    await setSessionData({ refreshToken: 'refresh-1' })

    expect(options.get('auth_session')).toMatchObject({
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: true,
      sameSite: 'lax',
      path: '/'
    })
  })

  it('writes auth_pkce with a 10-minute maxAge, HttpOnly, SameSite=Lax, path /', async () => {
    await setPKCEData({
      codeVerifier: 'verifier',
      state: 'state',
      nonce: 'nonce',
      callbackUrl: '/account'
    })

    expect(options.get('auth_pkce')).toMatchObject({
      maxAge: 60 * 10,
      httpOnly: true,
      sameSite: 'lax',
      path: '/'
    })
  })
})

describe('auth session cookie', () => {
  it('round-trips the refresh token through an encrypted cookie', async () => {
    await setSessionData({ refreshToken: 'refresh-1' })

    expect(jar.get('auth_session')).not.toContain('refresh-1')
    expect(await getSessionData()).toEqual({ refreshToken: 'refresh-1' })
  })

  it('is empty after it is destroyed', async () => {
    await setSessionData({ refreshToken: 'refresh-1' })

    await destroySession()

    expect(await getSessionData()).toEqual({ refreshToken: undefined })
  })
})

describe('PKCE cookie', () => {
  const pkce = {
    codeVerifier: 'verifier',
    state: 'state',
    nonce: 'nonce',
    callbackUrl: '/account'
  }

  it('is stored separately from the auth session', async () => {
    await setPKCEData(pkce)

    expect(jar.has('auth_pkce')).toBe(true)
    expect(await getPKCEData()).toEqual(pkce)
    expect(await getSessionData()).toEqual({ refreshToken: undefined })
  })

  it('is empty after it is destroyed', async () => {
    await setPKCEData(pkce)

    await destroyPKCESession()

    expect(await getPKCEData()).toEqual({
      codeVerifier: undefined,
      state: undefined,
      nonce: undefined,
      callbackUrl: undefined
    })
  })
})

import { describe, expect, it } from 'vite-plus/test'

import { loginErrorPath, loginHref, SERVER_ROUTES } from '@/lib/routes'

const routePath = (file: string) =>
  file
    .replace('/src/routes', '')
    .replace(/\.ts$/, '')
    .replace(/\/index$/, '')

describe('SERVER_ROUTES', () => {
  it('lists every file under src/routes/api', () => {
    const files = Object.keys(import.meta.glob('/src/routes/api/**/*.ts'))

    expect(files.map(routePath).sort()).toEqual(
      Object.values(SERVER_ROUTES).sort()
    )
  })
})

describe('loginErrorPath', () => {
  it('builds the login page URL with the error code', () => {
    expect(loginErrorPath('invalid_token')).toBe(
      '/auth/login?error=invalid_token'
    )
  })

  it('encodes a provider error so it cannot add parameters', () => {
    expect(loginErrorPath('x&callbackUrl=//evil.example.com')).toBe(
      '/auth/login?error=x%26callbackUrl%3D%2F%2Fevil.example.com'
    )
  })
})

describe('loginHref', () => {
  it('without a callback is the bare BFF login route', () => {
    expect(loginHref()).toBe('/api/auth/login')
  })

  it('encodes the callback URL', () => {
    expect(loginHref('/account')).toBe('/api/auth/login?callbackUrl=%2Faccount')
  })

  it('with signUp adds screen=signup after the callback', () => {
    expect(loginHref('/invitations/accept', { signUp: true })).toBe(
      '/api/auth/login?callbackUrl=%2Finvitations%2Faccept&screen=signup'
    )
  })
})

import { Elysia } from 'elysia'
import { describe, expect, it } from 'vite-plus/test'

import { authPlugin } from '@/modules/auth/auth.plugin.js'
import { send } from '@/test/fixtures.js'
import type { MalformedToken } from '@/test/identities.js'

const app = new Elysia()
  .use(authPlugin)
  .get('/verified', ({ user }) => ({ emailVerified: user.emailVerified }), {
    auth: true
  })
  .get('/name', ({ user }) => ({ name: user.name }), { auth: true })

const emailVerifiedFor = async (
  token: 'test-token' | 'unverified-token' | 'unclaimed-token'
) => (await send(app, 'GET', '/verified', { token })).json()

// send's token option takes only seeded tokens, so these go in the header.
const asBearer = (token: MalformedToken) => ({
  headers: { authorization: `Bearer ${token}` }
})

describe('authPlugin', () => {
  it('returns 401 for a validly signed token without an email claim', async () => {
    const res = await send(app, 'GET', '/name', asBearer('emailless-token'))

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({
      error: { message: 'Invalid or expired token' }
    })
  })

  it('falls back to the email when the name claim is missing', async () => {
    const res = await send(app, 'GET', '/name', asBearer('nameless-token'))

    expect(await res.json()).toEqual({ name: 'nameless@example.com' })
  })

  it('resolves the user from the X-Id-Token header when no Bearer token is sent', async () => {
    const res = await send(app, 'GET', '/name', {
      headers: { 'X-Id-Token': 'test-token' }
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ name: 'Test User' })
  })

  it('returns 401 when neither a Bearer token nor X-Id-Token is sent', async () => {
    const res = await send(app, 'GET', '/name')

    expect(res.status).toBe(401)
  })

  it('uses the name claim when present', async () => {
    const res = await send(app, 'GET', '/name', { token: 'test-token' })

    expect(await res.json()).toEqual({ name: 'Test User' })
  })

  it('marks the email verified when the claim is true', async () => {
    expect(await emailVerifiedFor('test-token')).toEqual({
      emailVerified: true
    })
  })

  it('marks the email unverified when the claim is false', async () => {
    expect(await emailVerifiedFor('unverified-token')).toEqual({
      emailVerified: false
    })
  })

  it('marks the email unverified when the claim is missing', async () => {
    expect(await emailVerifiedFor('unclaimed-token')).toEqual({
      emailVerified: false
    })
  })
})

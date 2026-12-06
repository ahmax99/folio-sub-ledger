import { Elysia } from 'elysia'
import { describe, expect, it } from 'vite-plus/test'

import { authPlugin } from '@/modules/auth/auth.plugin.js'
import { send } from '@/test/fixtures.js'

const app = new Elysia()
  .use(authPlugin)
  .get('/verified', ({ user }) => ({ emailVerified: user.emailVerified }), {
    auth: true
  })

const emailVerifiedFor = async (
  token: 'test-token' | 'unverified-token' | 'unclaimed-token'
) => (await send(app, 'GET', '/verified', { token })).json()

describe('authPlugin', () => {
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

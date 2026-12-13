import { describe, expect, it } from 'vite-plus/test'

import { PROTECTED_ROUTES, PUBLIC_AUTH_ROUTES } from '@/lib/routes'

import {
  AUTHORIZED_REDIRECTS,
  SETUP_REDIRECTS,
  toSessionState
} from '../access'

const firm = {
  id: '0193a000-0000-7000-8000-0000000000aa',
  name: 'Acme',
  role: 'OWNER'
} as const

describe('session redirects', () => {
  it('sends a signed-out visitor to login from authorized and setup pages', () => {
    expect(AUTHORIZED_REDIRECTS['signed-out']).toBe(PUBLIC_AUTH_ROUTES.LOGIN)
    expect(SETUP_REDIRECTS['signed-out']).toBe(PUBLIC_AUTH_ROUTES.LOGIN)
  })

  it('sends an identity without a firm to setup from authorized pages', () => {
    expect(AUTHORIZED_REDIRECTS['no-organization']).toBe(
      PROTECTED_ROUTES.ORGANIZATION_SETUP
    )
  })

  it('sends a user with a firm from setup to their firms', () => {
    expect(SETUP_REDIRECTS.ready).toBe(PROTECTED_ROUTES.FIRMS)
  })
})

describe('toSessionState', () => {
  it('a session with firms is ready; an empty list is no-organization', () => {
    expect(toSessionState([firm], 'jane@acme.test')).toEqual({
      status: 'ready',
      firms: [firm],
      email: 'jane@acme.test'
    })
    expect(toSessionState([], 'jane@acme.test')).toEqual({
      status: 'no-organization'
    })
  })
})

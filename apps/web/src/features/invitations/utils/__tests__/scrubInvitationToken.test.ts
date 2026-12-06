import { describe, expect, it } from 'vite-plus/test'

import {
  scrubBreadcrumb,
  scrubInvitationToken,
  scrubSentryEvent
} from '../scrubInvitationToken'

const token = '01938f3e-0000-7000-8000-000000000000.secret-secret-secret'

describe('scrubInvitationToken', () => {
  it.each([
    [
      `https://app.example.com/invitations/accept#${token}`,
      'https://app.example.com/invitations/accept'
    ],
    [`/invitations/accept#${token}`, '/invitations/accept'],
    [`/invitations/accept?x=1#${token}`, '/invitations/accept?x=1']
  ])('removes the fragment from %s', (url, expected) => {
    expect(scrubInvitationToken(url)).toBe(expected)
  })

  it.each([
    'https://app.example.com/organization/members#section',
    '/account',
    'not a url'
  ])('leaves %s unchanged', (url) => {
    expect(scrubInvitationToken(url)).toBe(url)
  })
})

describe('scrubSentryEvent', () => {
  it('scrubs the request url, the transaction name and breadcrumb urls', () => {
    const event = scrubSentryEvent({
      request: { url: `https://app.example.com/invitations/accept#${token}` },
      transaction: `/invitations/accept#${token}`,
      breadcrumbs: [
        { data: { from: `/invitations/accept#${token}`, to: '/account' } },
        {
          data: { url: `https://app.example.com/invitations/accept#${token}` }
        },
        { message: 'no data' }
      ]
    })

    expect(JSON.stringify(event)).not.toContain('secret')
    expect(event.request?.url).toBe(
      'https://app.example.com/invitations/accept'
    )
    expect(event.breadcrumbs?.[0]?.data?.to).toBe('/account')
  })

  it('scrubs a single breadcrumb', () => {
    expect(
      scrubBreadcrumb({ data: { to: `/invitations/accept#${token}` } })
    ).toEqual({ data: { to: '/invitations/accept' } })
  })
})

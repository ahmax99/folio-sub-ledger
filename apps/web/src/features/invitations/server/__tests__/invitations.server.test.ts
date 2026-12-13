import { setResponseHeader } from '@tanstack/react-start/server'

import { AppError } from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { deliverInvitationEmail } from '@/features/mailing/server/invitationEmail.server'
import { fetchMock, lastRequest, respondWith } from '@/test/http'

import {
  clearInvitationToken,
  readInvitationToken,
  saveInvitationToken
} from '../invitationCookie.server'
import {
  acceptInvitation,
  inviteMember,
  listInvitations,
  lookupInvitation,
  openInvitation,
  revokeInvitation
} from '../invitations.server'

vi.mock('@/lib/serverApiClient.server', async () => {
  const { testClient } = await import('@/test/http')

  return { serverAuthApiClient: testClient, serverApiClient: testClient }
})

vi.mock('@tanstack/react-start/server', () => ({
  setResponseHeader: vi.fn()
}))

vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))

vi.mock('@/features/mailing/server/invitationEmail.server', () => ({
  deliverInvitationEmail: vi.fn()
}))

vi.mock('../invitationCookie.server', () => ({
  saveInvitationToken: vi.fn(),
  readInvitationToken: vi.fn(),
  clearInvitationToken: vi.fn()
}))

const TOKEN = '0193a000-0000-7000-8000-000000000009.secret-part'

const invitation = {
  id: '0193a000-0000-7000-8000-000000000001',
  email: 'new@acme.test',
  role: 'ANALYST',
  createdAt: '2026-12-05T00:00:00.000Z',
  expiresAt: '2026-12-12T00:00:00.000Z'
}

const landing = {
  organizationName: 'Acme',
  role: 'ANALYST',
  expiresAt: '2026-12-12T00:00:00.000Z'
}

const ORG_ID = '0193a000-0000-7000-8000-0000000000aa'

const respondEmpty = (status: number) =>
  fetchMock.mockResolvedValueOnce(new Response(null, { status }))

beforeEach(() => {
  vi.mocked(readInvitationToken).mockResolvedValue(TOKEN)
})

describe('inviteMember', () => {
  it('posts to the API, sends the email and returns no token', async () => {
    respondWith({ invitation, token: TOKEN, organizationName: 'Acme' }, 201)
    vi.mocked(deliverInvitationEmail).mockReturnValue(
      okAsync({ id: 'email-1' })
    )

    const result = await inviteMember(ORG_ID, {
      email: 'new@acme.test',
      role: 'ANALYST'
    })

    expect(result).toEqual({ status: 'sent', invitation })
    expect(JSON.stringify(result)).not.toContain('secret-part')
    expect(lastRequest().method).toBe('POST')
    expect(lastRequest().url).toBe('http://api.test/invitations')
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
    expect(deliverInvitationEmail).toHaveBeenCalledWith({
      email: 'new@acme.test',
      organizationName: 'Acme',
      role: 'ANALYST',
      token: TOKEN
    })
  })

  it('revokes the invitation and reports email_not_sent when the send fails', async () => {
    respondWith({ invitation, token: TOKEN, organizationName: 'Acme' }, 201)
    respondEmpty(204)
    vi.mocked(deliverInvitationEmail).mockReturnValue(
      errAsync(new AppError('INTERNAL_ERROR', 'resend down'))
    )

    expect(
      await inviteMember(ORG_ID, { email: 'new@acme.test', role: 'ANALYST' })
    ).toEqual({
      status: 'refused',
      reason: 'email_not_sent',
      message: 'We could not send the invitation email. Try again.'
    })
    expect(lastRequest().method).toBe('DELETE')
    expect(lastRequest().url).toBe(
      `http://api.test/invitations/${invitation.id}`
    )
  })

  it.each([
    [409, 'already_member', 'This person is already a member of your firm'],
    [429, 'limit_reached', 'Your firm has sent too many invitations.']
  ])(
    'returns a %i as the %s refusal without sending email',
    async (status, reason, message) => {
      vi.mocked(deliverInvitationEmail).mockClear()
      respondWith({ error: { message } }, status)

      expect(
        await inviteMember(ORG_ID, { email: 'new@acme.test', role: 'ANALYST' })
      ).toEqual({ status: 'refused', reason, message })
      expect(deliverInvitationEmail).not.toHaveBeenCalled()
    }
  )
})

describe('listInvitations', () => {
  it('GETs invitations and marks the response private, no-store', async () => {
    respondWith([invitation])

    expect(await listInvitations(ORG_ID)).toEqual([invitation])
    expect(lastRequest().url).toBe('http://api.test/invitations')
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
    expect(setResponseHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store'
    )
  })
})

describe('revokeInvitation', () => {
  it('DELETEs the invitation', async () => {
    respondEmpty(204)

    await revokeInvitation(ORG_ID, { id: invitation.id })

    expect(lastRequest().method).toBe('DELETE')
    expect(lastRequest().url).toBe(
      `http://api.test/invitations/${invitation.id}`
    )
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })
})

describe('openInvitation', () => {
  it('keeps the token in the cookie and sends it to the API only in the body', async () => {
    respondWith(landing)

    expect(await openInvitation({ token: TOKEN })).toEqual(landing)
    expect(saveInvitationToken).toHaveBeenCalledWith(TOKEN)
    expect(lastRequest().url).toBe('http://api.test/invitations/lookup')
    expect(await lastRequest().json()).toEqual({ token: TOKEN })
    expect(setResponseHeader).toHaveBeenCalledWith(
      'Referrer-Policy',
      'no-referrer'
    )
  })

  it('returns null and drops the cookie for an invalid token', async () => {
    respondWith({ error: { message: 'not valid' } }, 404)

    expect(await openInvitation({ token: TOKEN })).toBeNull()
    expect(clearInvitationToken).toHaveBeenCalled()
  })
})

describe('lookupInvitation', () => {
  it('returns null without calling the API when there is no cookie', async () => {
    vi.mocked(readInvitationToken).mockResolvedValue(undefined)
    fetchMock.mockClear()

    expect(await lookupInvitation()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('acceptInvitation', () => {
  it('sends the token only in the request body and drops the cookie', async () => {
    respondWith({
      orgId: '0193a000-0000-7000-8000-000000000009',
      role: 'ANALYST'
    })

    expect(await acceptInvitation()).toEqual({
      status: 'accepted',
      orgId: '0193a000-0000-7000-8000-000000000009',
      role: 'ANALYST'
    })
    expect(lastRequest().url).toBe('http://api.test/invitations/accept')
    expect(lastRequest().url).not.toContain('secret-part')
    expect(await lastRequest().json()).toEqual({ token: TOKEN })
    expect(clearInvitationToken).toHaveBeenCalled()
    expect(setResponseHeader).toHaveBeenCalledWith(
      'Referrer-Policy',
      'no-referrer'
    )
  })

  it('returns an API refusal as a value with its message', async () => {
    respondWith(
      {
        error: {
          message: 'This invitation was sent to a different email address.'
        }
      },
      403
    )

    expect(await acceptInvitation()).toEqual({
      status: 'refused',
      code: 'FORBIDDEN',
      message: 'This invitation was sent to a different email address.'
    })
  })

  it('refuses without calling the API when there is no cookie', async () => {
    vi.mocked(readInvitationToken).mockResolvedValue(undefined)
    fetchMock.mockClear()

    expect(await acceptInvitation()).toMatchObject({
      status: 'refused',
      code: 'NOT_FOUND'
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

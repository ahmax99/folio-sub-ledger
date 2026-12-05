import { setResponseHeader } from '@tanstack/react-start/server'

import {
  type AcceptedInvitation,
  type CreateInvitationBody,
  type CreatedInvitation,
  ErrorModel,
  type InvitationIdParams,
  type InvitationLanding,
  type InvitationList
} from '@shared/config'

import { logger } from '@/config/logger.server'
import { AppError } from '@/features/error/lib/AppError'
import { catchAsyncError } from '@/features/error/utils/catchError'
import { deliverInvitationEmail } from '@/features/mailing/server/invitationEmail.server'
import {
  serverApiClient,
  serverAuthApiClient
} from '@/lib/serverApiClient.server'

import type { AcceptOutcome, InviteOutcome } from '../schemas/invitation.schema'

import {
  clearInvitationToken,
  readInvitationToken,
  saveInvitationToken
} from './invitationCookie.server'

const log = logger.child({ module: 'invitations' })

const INVITATION_UNAVAILABLE =
  'This invitation is not valid. Ask the firm to send a new one.'

const REFUSAL_CODES = {
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT'
} as const

const isRefusal = (status: number): status is keyof typeof REFUSAL_CODES =>
  status in REFUSAL_CODES

// The token must not leak through a Referer header from the landing page.
const noReferrer = () => setResponseHeader('Referrer-Policy', 'no-referrer')

export const revokeInvitation = async ({ id }: InvitationIdParams) => {
  await serverAuthApiClient.delete(`invitations/${id}`)
}

const INVITE_REFUSALS = {
  409: 'already_member',
  429: 'limit_reached'
} as const

export const inviteMember = async (
  data: CreateInvitationBody
): Promise<InviteOutcome> => {
  const response = await serverAuthApiClient.post('invitations', {
    json: data,
    throwHttpErrors: (status) => !(status in INVITE_REFUSALS)
  })
  if (response.status in INVITE_REFUSALS) {
    const body = ErrorModel.errorBody.safeParse(await response.json())
    return {
      status: 'refused',
      reason: INVITE_REFUSALS[response.status as keyof typeof INVITE_REFUSALS],
      message: body.data?.error.message ?? ''
    }
  }
  const { invitation, token, organizationName } =
    await response.json<CreatedInvitation>()

  const sent = await deliverInvitationEmail({
    email: invitation.email,
    organizationName,
    role: invitation.role,
    token
  })
  if (sent.isErr()) {
    log.warn(
      { invitationId: invitation.id, error: sent.error.message },
      'Invitation email not sent'
    )
    // Revoke, so no invitation exists that its invitee never received.
    const revoked = await catchAsyncError(
      revokeInvitation({ id: invitation.id })
    )
    if (revoked.isErr())
      log.error(
        { invitationId: invitation.id },
        'Unsent invitation could not be revoked'
      )
    return {
      status: 'refused',
      reason: 'email_not_sent',
      message: 'We could not send the invitation email. Try again.'
    }
  }
  // Only the list item: the token never reaches the browser.
  return { status: 'sent', invitation }
}

export const listInvitations = async () => {
  // Invitee emails are personal data, like the member list.
  setResponseHeader('Cache-Control', 'private, no-store')
  return serverAuthApiClient.get('invitations').json<InvitationList>()
}

const lookup = async (token: string) => {
  const response = await serverApiClient.post('invitations/lookup', {
    json: { token },
    throwHttpErrors: false
  })
  if (response.status === 404) {
    await clearInvitationToken()
    return null
  }
  if (!response.ok)
    throw new AppError('INTERNAL_ERROR', 'We could not open the invitation')
  return response.json<InvitationLanding>()
}

export const openInvitation = async ({ token }: { token: string }) => {
  noReferrer()
  await saveInvitationToken(token)
  return lookup(token)
}

export const lookupInvitation = async () => {
  noReferrer()
  const token = await readInvitationToken()
  return token ? lookup(token) : null
}

export const acceptInvitation = async (): Promise<AcceptOutcome> => {
  noReferrer()
  const token = await readInvitationToken()
  if (!token)
    return {
      status: 'refused',
      code: 'NOT_FOUND',
      message: INVITATION_UNAVAILABLE
    }

  const response = await serverAuthApiClient.post('invitations/accept', {
    json: { token },
    throwHttpErrors: false
  })
  if (response.ok) {
    await clearInvitationToken()
    return {
      status: 'accepted',
      ...(await response.json<AcceptedInvitation>())
    }
  }
  if (!isRefusal(response.status))
    throw new AppError('INTERNAL_ERROR', 'We could not accept the invitation')

  // A dead token is cleared; a refusal the invitee can fix (sign in as someone else) keeps it.
  if (response.status === 404) await clearInvitationToken()
  // Expected refusals render on the landing screen, not as a toast or a Sentry event.
  const body = ErrorModel.errorBody.safeParse(await response.json())
  return {
    status: 'refused',
    code: REFUSAL_CODES[response.status],
    message: body.data?.error.message ?? INVITATION_UNAVAILABLE
  }
}

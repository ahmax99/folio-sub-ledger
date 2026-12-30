import { setResponseHeader } from '@tanstack/react-start/server'

import {
  type AcceptedInvitation,
  type CreateInvitationBody,
  type CreatedInvitation,
  type ErrorCode,
  ErrorModel,
  findErrorCode,
  INVITATION_MESSAGES,
  type InvitationIdParams,
  type InvitationLanding,
  type InvitationList,
  type OrgIdParams,
  AppError,
  ORG_ID_HEADER
} from '@shared/config'

import { logger } from '@/config/logger.server'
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

const ACCEPT_REFUSAL_CODES = [
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT'
] as const satisfies readonly ErrorCode[]

// The token must not leak through a Referer header from the landing page.
const noReferrer = () => setResponseHeader('Referrer-Policy', 'no-referrer')

export const revokeInvitation = async (
  orgId: OrgIdParams['orgId'],
  { id }: InvitationIdParams
) => {
  await serverAuthApiClient.delete(`invitations/${id}`, {
    headers: { [ORG_ID_HEADER]: orgId }
  })
}

const INVITE_REFUSALS = {
  CONFLICT: 'already_member',
  RATE_LIMIT_EXCEEDED: 'limit_reached'
} as const

const INVITE_REFUSAL_CODES = Object.keys(INVITE_REFUSALS) as Array<
  keyof typeof INVITE_REFUSALS
>

export const inviteMember = async (
  orgId: OrgIdParams['orgId'],
  data: CreateInvitationBody
): Promise<InviteOutcome> => {
  const response = await serverAuthApiClient.post('invitations', {
    json: data,
    headers: { [ORG_ID_HEADER]: orgId },
    throwHttpErrors: (status) => !findErrorCode(INVITE_REFUSAL_CODES, status)
  })
  const refusal = findErrorCode(INVITE_REFUSAL_CODES, response.status)
  if (refusal) {
    const body = ErrorModel.errorBody.safeParse(await response.json())

    return {
      status: 'refused',
      reason: INVITE_REFUSALS[refusal],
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
      {
        invitationId: invitation.id,
        error: (sent.error.cause as Error | undefined)?.message
      },
      'Invitation email not sent'
    )
    // Revoke, so no invitation exists that its invitee never received.
    const revoked = await catchAsyncError(
      revokeInvitation(orgId, { id: invitation.id })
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

export const listInvitations = async (orgId: OrgIdParams['orgId']) => {
  // Invitee emails are personal data, like the member list.
  setResponseHeader('Cache-Control', 'private, no-store')

  return serverAuthApiClient
    .get('invitations', { headers: { [ORG_ID_HEADER]: orgId } })
    .json<InvitationList>()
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
      message: INVITATION_MESSAGES.notFound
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
  const code = findErrorCode(ACCEPT_REFUSAL_CODES, response.status)
  if (!code)
    throw new AppError('INTERNAL_ERROR', 'We could not accept the invitation')

  // A dead token is cleared; a refusal the invitee can fix (sign in as someone else) keeps it.
  if (code === 'NOT_FOUND') await clearInvitationToken()
  // Expected refusals render on the landing screen, not as a toast or a Sentry event.
  const body = ErrorModel.errorBody.safeParse(await response.json())

  return {
    status: 'refused',
    code,
    message: body.data?.error.message ?? INVITATION_MESSAGES.notFound
  }
}

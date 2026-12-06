import type { AcceptOutcome } from '../schemas/invitation.schema'

type AcceptRefusalCode = Extract<AcceptOutcome, { status: 'refused' }>['code']

export const INVITE_REFUSAL_ALERTS = {
  limit_reached: {
    title: 'Invitation limit reached',
    description:
      'Your firm can send 20 invitations an hour and have 100 pending at once. Revoke unused invitations or try again later.'
  },
  email_not_sent: {
    title: 'Invitation not sent',
    description: 'We could not send the invitation email. Try again.'
  }
}

export const ACCEPT_REFUSAL_TITLES: Record<AcceptRefusalCode, string> = {
  NOT_FOUND: "This invitation can't be used",
  FORBIDDEN: "You can't accept this invitation with this account",
  CONFLICT: "You're already a member"
}

export const INVALID_INVITATION_MESSAGE =
  'This invitation is not valid. Ask the firm to send a new one.'

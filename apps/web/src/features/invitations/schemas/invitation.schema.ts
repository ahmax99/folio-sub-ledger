import type {
  AcceptedInvitation,
  ErrorCode,
  InvitationListItem
} from '@shared/config'

// What the landing screen shows after Accept: a refusal is an expected outcome, not an error.
export type AcceptOutcome =
  | ({ status: 'accepted' } & AcceptedInvitation)
  | {
      status: 'refused'
      code: Extract<ErrorCode, 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT'>
      message: string
    }

// Expected invite failures stay on the form instead of becoming a toast or the error screen.
export type InviteOutcome =
  | { status: 'sent'; invitation: InvitationListItem }
  | {
      status: 'refused'
      reason: 'already_member' | 'limit_reached' | 'email_not_sent'
      message: string
    }

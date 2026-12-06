import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/molecules'
import { ROLE_LABELS } from '@/features/organization/constants/role'

import { INVITE_REFUSAL_ALERTS } from '../../constants/invitationCopy'
import type { InviteOutcome } from '../../schemas/invitation.schema'
import { InvitationDate } from '../atoms/InvitationDate'

// An already-member refusal shows on the email field instead, so it renders nothing here.
export const OutcomeAlert = ({
  outcome
}: Readonly<{ outcome: InviteOutcome }>) => {
  const { title, description } = INVITE_REFUSAL_ALERTS[outcome.reason]
  
  if (outcome.status === 'sent') {
    const { email, role, expiresAt } = outcome.invitation
    return (
      <Alert role="status">
        <CircleCheckIcon aria-hidden="true" />
        <AlertTitle>Invitation sent</AlertTitle>
        <AlertDescription>
          We emailed <strong className="text-foreground">{email}</strong>. They
          join as {ROLE_LABELS[role]} if they accept by{' '}
          <InvitationDate iso={expiresAt} />.
        </AlertDescription>
      </Alert>
    )
  }
  if (outcome.reason === 'already_member') return null
  
  return (
    <Alert role="alert" variant="destructive">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  )
}

import { useState } from 'react'

import { type CreateInvitationBody, InvitationModel } from '@shared/config'
import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/molecules'
import { AppError } from '@/features/error/lib/AppError'
import { ROLE_LABELS } from '@/features/organization/constants/role'
import { useAppForm } from '@/lib/form'

import { INVITABLE_ROLE_OPTIONS } from '../constants/roles'
import { useInvitationActions } from '../hooks/useInvitationActions'
import type { InviteOutcome } from '../schemas/invitation.schema'
import { formatInvitationDate } from '../utils/formatInvitationDate'

const REFUSAL_ALERTS = {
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

const OutcomeAlert = ({ outcome }: Readonly<{ outcome: InviteOutcome }>) => {
  if (outcome.status === 'sent') {
    const { email, role, expiresAt } = outcome.invitation
    return (
      <Alert role="status">
        <CircleCheckIcon aria-hidden="true" />
        <AlertTitle>Invitation sent</AlertTitle>
        <AlertDescription>
          We emailed <strong className="text-foreground">{email}</strong>. They
          join as {ROLE_LABELS[role]} if they accept by{' '}
          <span className="font-mono">{formatInvitationDate(expiresAt)}</span>.
        </AlertDescription>
      </Alert>
    )
  }
  if (outcome.reason === 'already_member') return null
  const { title, description } = REFUSAL_ALERTS[outcome.reason]
  return (
    <Alert role="alert" variant="destructive">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  )
}

export const InviteMemberForm = () => {
  const { invite } = useInvitationActions()
  const [outcome, setOutcome] = useState<InviteOutcome | null>(null)
  const defaultValues: CreateInvitationBody = { email: '', role: 'ANALYST' }
  const form = useAppForm({
    defaultValues,
    validators: { onChange: InvitationModel.createInvitationBody },
    onSubmit: async ({ value, formApi }) => {
      setOutcome(null)
      const result = await invite.mutateAsync(
        InvitationModel.createInvitationBody.parse(value)
      )
      setOutcome(result)
      if (result.status === 'sent') formApi.reset()
      // form.Form puts these fields on the matching input.
      else if (result.reason === 'already_member')
        throw new AppError('CONFLICT', result.message, {
          email: result.message
        })
    }
  })

  return (
    <section aria-labelledby="invite-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-medium" id="invite-heading">
          Invite a colleague
        </h2>
        <p className="text-muted-foreground text-sm">
          Invite only people who work at your firm. They get an email with a
          link that works once and expires after 7 days.
        </p>
      </div>
      {outcome && <OutcomeAlert outcome={outcome} />}
      <form.AppForm>
        <form.Form>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0 sm:flex-1">
                  <form.AppField name="email">
                    {(field) => (
                      <field.Input
                        autoComplete="off"
                        disabled={isSubmitting}
                        label="Email"
                        placeholder="name@yourfirm.com"
                        type="email"
                      />
                    )}
                  </form.AppField>
                </div>
                <div className="sm:w-44">
                  <form.AppField name="role">
                    {(field) => (
                      <field.Select
                        disabled={isSubmitting}
                        label="Role"
                        options={INVITABLE_ROLE_OPTIONS}
                      />
                    )}
                  </form.AppField>
                </div>
                <form.SubmitButton className="sm:mt-[30px] sm:w-auto">
                  Send invitation
                </form.SubmitButton>
              </div>
            )}
          </form.Subscribe>
        </form.Form>
      </form.AppForm>
    </section>
  )
}

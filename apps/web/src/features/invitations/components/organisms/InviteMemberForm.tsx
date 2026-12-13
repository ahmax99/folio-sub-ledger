import { useState } from 'react'

import {
  type CreateInvitationBody,
  InvitationModel,
  AppError
} from '@shared/config'

import { SectionHeading } from '@/components/molecules'
import { useAppForm } from '@/lib/form'

import { INVITABLE_ROLE_OPTIONS } from '../../constants/roles'
import { useInvitationActions } from '../../hooks/useInvitationActions'
import type { InviteOutcome } from '../../schemas/invitation.schema'
import { OutcomeAlert } from '../molecules/OutcomeAlert'

export const InviteMemberForm = ({ orgId }: Readonly<{ orgId: string }>) => {
  const { invite } = useInvitationActions(orgId)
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
      else if (result.reason === 'already_member')
        throw new AppError('CONFLICT', result.message, {
          email: result.message
        })
    }
  })

  return (
    <section aria-labelledby="invite-heading" className="flex flex-col gap-4">
      <SectionHeading
        description="Invite only people who work at your firm. They get an email with a link that works once and expires after 7 days."
        id="invite-heading"
        title="Invite a colleague"
      />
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

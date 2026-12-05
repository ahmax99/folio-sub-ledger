import { z } from 'zod'

const invitableRole = z.enum(['ANALYST', 'REVIEWER'])

// Normalised here so creation and acceptance compare the same form.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Enter an email address of at most 254 characters.')
  .pipe(z.email('Enter an email address, like name@yourfirm.com.'))

const invitationListItem = z.object({
  id: z.uuid(),
  email: z.string(),
  role: invitableRole,
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime()
})

export const InvitationModel = {
  invitableRole,
  email,
  createInvitationBody: z.object({ email, role: invitableRole }),
  invitationIdParams: z.object({ id: z.uuid() }),
  // Loose on purpose: a malformed token gets the same 404 as an unknown one.
  invitationTokenBody: z.object({ token: z.string().min(1).max(256) }),
  invitationListItem,
  invitationList: z.array(invitationListItem),
  createdInvitation: z.object({
    invitation: invitationListItem,
    token: z.string(),
    organizationName: z.string()
  }),
  invitationLanding: z.object({
    organizationName: z.string(),
    role: invitableRole,
    expiresAt: z.iso.datetime()
  }),
  acceptedInvitation: z.object({ orgId: z.uuid(), role: invitableRole })
}

export type InvitableRole = z.infer<typeof InvitationModel.invitableRole>
export type CreateInvitationBody = z.infer<
  typeof InvitationModel.createInvitationBody
>
export type InvitationIdParams = z.infer<
  typeof InvitationModel.invitationIdParams
>
export type InvitationTokenBody = z.infer<
  typeof InvitationModel.invitationTokenBody
>
export type InvitationListItem = z.infer<
  typeof InvitationModel.invitationListItem
>
export type InvitationList = z.infer<typeof InvitationModel.invitationList>
export type CreatedInvitation = z.infer<
  typeof InvitationModel.createdInvitation
>
export type InvitationLanding = z.infer<
  typeof InvitationModel.invitationLanding
>
export type AcceptedInvitation = z.infer<
  typeof InvitationModel.acceptedInvitation
>

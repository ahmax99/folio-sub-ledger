import type { InvitableRole } from '@shared/config'

import { env } from '@/config/env.server'
import { ROLE_LABELS } from '@/features/organization/constants/role'

import { InvitationEmail } from './emails/InvitationEmail.server'
import { sendEmail } from './sendEmail.server'

interface InvitationEmailParams {
  email: string
  organizationName: string
  role: InvitableRole
  token: string
}

export const deliverInvitationEmail = ({
  email,
  organizationName,
  role,
  token
}: InvitationEmailParams) =>
  sendEmail({
    user: { email, name: email },
    subject: `${organizationName} invited you to Folio`,
    react: InvitationEmail({
      organizationName,
      roleLabel: ROLE_LABELS[role],
      // A fragment never reaches a server, CloudFront log or Referer header.
      acceptUrl: `${env.BASE_URL}/invitations/accept#${token}`
    })
  })

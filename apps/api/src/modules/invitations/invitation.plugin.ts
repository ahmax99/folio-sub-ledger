import { Elysia } from 'elysia'

import { InvitationService } from '@/modules/invitations/invitation.service.js'

export const invitationPlugin = new Elysia({
  name: 'invitation-plugin'
}).decorate({ invitationService: InvitationService })

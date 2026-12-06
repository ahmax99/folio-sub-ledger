import { createServerFn } from '@tanstack/react-start'

import { InvitationModel } from '@shared/config'

import { callApi } from '@/features/error/lib/handleApiError'

import * as invitationsApi from './server/invitations.server'

export const inviteMember = createServerFn({ method: 'POST' })
  .validator(InvitationModel.createInvitationBody)
  .handler(async ({ data }) => callApi(invitationsApi.inviteMember(data)))

export const fetchInvitations = createServerFn().handler(async () =>
  callApi(invitationsApi.listInvitations())
)

export const revokeInvitation = createServerFn({ method: 'POST' })
  .validator(InvitationModel.invitationIdParams)
  .handler(async ({ data }) => callApi(invitationsApi.revokeInvitation(data)))

// POST, so the token travels in the request body, never in a URL.
export const openInvitation = createServerFn({ method: 'POST' })
  .validator(InvitationModel.invitationTokenBody)
  .handler(async ({ data }) => callApi(invitationsApi.openInvitation(data)))

export const fetchInvitationLanding = createServerFn().handler(async () =>
  callApi(invitationsApi.lookupInvitation())
)

export const acceptInvitation = createServerFn({ method: 'POST' }).handler(
  async () => callApi(invitationsApi.acceptInvitation())
)

import { createServerFn } from '@tanstack/react-start'

import { InvitationModel, OrganizationModel } from '@shared/config'

import { callApi } from '@/features/error/lib/handleApiError'

import * as invitationsApi from './server/invitations.server'

const { orgIdParams } = OrganizationModel

export const inviteMember = createServerFn({ method: 'POST' })
  .validator(InvitationModel.createInvitationBody.extend(orgIdParams.shape))
  .handler(async ({ data: { orgId, ...data } }) =>
    callApi(invitationsApi.inviteMember(orgId, data))
  )

export const fetchInvitations = createServerFn()
  .validator(orgIdParams)
  .handler(async ({ data: { orgId } }) =>
    callApi(invitationsApi.listInvitations(orgId))
  )

export const revokeInvitation = createServerFn({ method: 'POST' })
  .validator(InvitationModel.invitationIdParams.extend(orgIdParams.shape))
  .handler(async ({ data: { orgId, id } }) =>
    callApi(invitationsApi.revokeInvitation(orgId, { id }))
  )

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

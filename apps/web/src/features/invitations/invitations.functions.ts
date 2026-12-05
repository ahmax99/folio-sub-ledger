import { createServerFn } from '@tanstack/react-start'

import { InvitationModel } from '@shared/config'

import { handleApiError } from '@/features/error/lib/handleApiError'
import { catchAsyncError } from '@/features/error/utils/catchError'

import * as invitationsApi from './server/invitations.server'

export const inviteMember = createServerFn({ method: 'POST' })
  .validator(InvitationModel.createInvitationBody)
  .handler(async ({ data }) =>
    handleApiError(catchAsyncError(invitationsApi.inviteMember(data)))
  )

export const fetchInvitations = createServerFn().handler(async () =>
  handleApiError(catchAsyncError(invitationsApi.listInvitations()))
)

export const revokeInvitation = createServerFn({ method: 'POST' })
  .validator(InvitationModel.invitationIdParams)
  .handler(async ({ data }) =>
    handleApiError(catchAsyncError(invitationsApi.revokeInvitation(data)))
  )

// POST, so the token travels in the request body, never in a URL.
export const openInvitation = createServerFn({ method: 'POST' })
  .validator(InvitationModel.invitationTokenBody)
  .handler(async ({ data }) =>
    handleApiError(catchAsyncError(invitationsApi.openInvitation(data)))
  )

export const fetchInvitationLanding = createServerFn().handler(async () =>
  handleApiError(catchAsyncError(invitationsApi.lookupInvitation()))
)

export const acceptInvitation = createServerFn({ method: 'POST' }).handler(
  async () => handleApiError(catchAsyncError(invitationsApi.acceptInvitation()))
)

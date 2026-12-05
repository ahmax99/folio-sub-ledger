import { queryOptions } from '@tanstack/react-query'

import {
  fetchInvitationLanding,
  fetchInvitations
} from '../invitations.functions'

// #109 adds the firm id to this key; invite and revoke invalidate it.
export const invitationsQueryOptions = queryOptions({
  queryKey: ['organization', 'invitations'],
  queryFn: () => fetchInvitations()
})

export const invitationLandingQueryOptions = queryOptions({
  queryKey: ['invitations', 'landing'],
  queryFn: () => fetchInvitationLanding()
})

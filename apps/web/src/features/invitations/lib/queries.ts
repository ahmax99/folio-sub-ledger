import { queryOptions } from '@tanstack/react-query'

import type { OrgIdParams } from '@shared/config'

import {
  fetchInvitationLanding,
  fetchInvitations
} from '../invitations.functions'

export const invitationsQueryOptions = (orgId: OrgIdParams['orgId']) =>
  queryOptions({
    queryKey: ['organization', orgId, 'invitations'],
    queryFn: () => fetchInvitations({ data: { orgId } })
  })

export const invitationLandingQueryOptions = queryOptions({
  queryKey: ['invitations', 'landing'],
  queryFn: () => fetchInvitationLanding()
})

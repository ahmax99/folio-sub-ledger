import { queryOptions } from '@tanstack/react-query'

import type { OrgIdParams } from '@shared/config'

import { fetchCurrentMember, fetchMembers } from '../organization.functions'

type OrgId = OrgIdParams['orgId']

// Keys carry the firm, so two firms never share cached data. Member mutations invalidate this key.
export const membersQueryOptions = (orgId: OrgId) =>
  queryOptions({
    queryKey: ['organization', orgId, 'members'],
    queryFn: () => fetchMembers({ data: { orgId } })
  })

export const currentMemberQueryOptions = (orgId: OrgId) =>
  queryOptions({
    queryKey: ['organization', orgId, 'me'],
    queryFn: () => fetchCurrentMember({ data: { orgId } })
  })

import { queryOptions } from '@tanstack/react-query'

import type { OrgIdParams } from '@shared/config'

import { fetchCurrentMember, fetchMembers } from '../organization.functions'

type OrgId = OrgIdParams['orgId']

// Every query of one firm starts with this key, so two firms never share cached data.
export const firmQueryKey = (orgId: OrgId) => ['organization', orgId] as const

export const membersQueryOptions = (orgId: OrgId) =>
  queryOptions({
    queryKey: [...firmQueryKey(orgId), 'members'],
    queryFn: () => fetchMembers({ data: { orgId } })
  })

export const currentMemberQueryOptions = (orgId: OrgId) =>
  queryOptions({
    queryKey: [...firmQueryKey(orgId), 'me'],
    queryFn: () => fetchCurrentMember({ data: { orgId } })
  })

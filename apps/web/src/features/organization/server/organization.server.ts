import { setResponseHeader } from '@tanstack/react-start/server'

import type {
  ChangeRoleBody,
  MemberList,
  MemberListItem,
  Organization,
  SetupOrganizationBody,
  UserIdParams
} from '@shared/config'

import { serverAuthApiClient } from '@/lib/serverApiClient.server'

export const setupOrganization = async (data: SetupOrganizationBody) =>
  serverAuthApiClient
    .post('organizations', {
      json: data,
      context: { route: '/api/v1/organizations/' }
    })
    .json<Organization>()

export const listMembers = async () => {
  // The member list is personal data: during SSR this marks the HTML that embeds it, otherwise the RPC response.
  setResponseHeader('Cache-Control', 'private, no-store')

  return serverAuthApiClient
    .get('users', { context: { route: '/api/v1/users/' } })
    .json<MemberList>()
}

export const changeMemberRole = async (
  id: UserIdParams['id'],
  data: ChangeRoleBody
) =>
  serverAuthApiClient
    .patch(`users/${id}/role`, { json: data })
    .json<MemberListItem>()

export const removeMember = async (id: UserIdParams['id']) =>
  serverAuthApiClient.delete(`users/${id}`).json<MemberListItem>()

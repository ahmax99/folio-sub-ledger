import { setResponseHeader } from '@tanstack/react-start/server'

import { ORG_ID_HEADER } from '@shared/config'
import type {
  ChangeRoleBody,
  FirmSwitchBody,
  MemberList,
  MemberListItem,
  Organization,
  SetupOrganizationBody,
  User,
  OrgIdParams,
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

export const listMembers = async (orgId: OrgIdParams['orgId']) => {
  // The member list is personal data: during SSR this marks the HTML that embeds it, otherwise the RPC response.
  setResponseHeader('Cache-Control', 'private, no-store')

  return serverAuthApiClient
    .get('users', {
      headers: { [ORG_ID_HEADER]: orgId },
      context: { route: '/api/v1/users/' }
    })
    .json<MemberList>()
}

export const changeMemberRole = async (
  orgId: OrgIdParams['orgId'],
  id: UserIdParams['id'],
  data: ChangeRoleBody
) =>
  serverAuthApiClient
    .patch(`users/${id}/role`, {
      json: data,
      headers: { [ORG_ID_HEADER]: orgId }
    })
    .json<MemberListItem>()

export const removeMember = async (
  orgId: OrgIdParams['orgId'],
  id: UserIdParams['id']
) =>
  serverAuthApiClient
    .delete(`users/${id}`, { headers: { [ORG_ID_HEADER]: orgId } })
    .json<MemberListItem>()

// Writes the API's audit line for a switch into orgId, the destination firm.
export const recordFirmSwitch = async (
  orgId: OrgIdParams['orgId'],
  body: FirmSwitchBody
) => {
  await serverAuthApiClient.post('organizations/switch', {
    json: body,
    headers: { [ORG_ID_HEADER]: orgId }
  })
}

// The caller's own row in this firm, for the firm layout.
export const getCurrentMember = async (orgId: OrgIdParams['orgId']) =>
  serverAuthApiClient
    .get('users/me', {
      headers: { [ORG_ID_HEADER]: orgId },
      context: { route: '/api/v1/users/me' }
    })
    .json<User>()

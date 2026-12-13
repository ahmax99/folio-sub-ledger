import { createServerFn } from '@tanstack/react-start'

import { OrganizationModel, UserModel } from '@shared/config'

import { callApi } from '@/features/error/lib/handleApiError'

import * as organizationApi from './server/organization.server'

export const setupOrganization = createServerFn({ method: 'POST' })
  .validator(OrganizationModel.setupOrganizationBody)
  .handler(async ({ data }) => callApi(organizationApi.setupOrganization(data)))

const memberInput = UserModel.userIdParams.extend(
  OrganizationModel.orgIdParams.shape
)

export const fetchMembers = createServerFn()
  .validator(OrganizationModel.orgIdParams)
  .handler(async ({ data: { orgId } }) =>
    callApi(organizationApi.listMembers(orgId))
  )

export const fetchCurrentMember = createServerFn()
  .validator(OrganizationModel.orgIdParams)
  .handler(async ({ data: { orgId } }) =>
    callApi(organizationApi.getCurrentMember(orgId))
  )

export const recordFirmSwitch = createServerFn({ method: 'POST' })
  .validator(
    OrganizationModel.orgIdParams.extend(OrganizationModel.firmSwitchBody.shape)
  )
  .handler(async ({ data: { orgId, fromOrgId } }) =>
    callApi(organizationApi.recordFirmSwitch(orgId, { fromOrgId }))
  )

export const changeMemberRole = createServerFn({ method: 'POST' })
  .validator(memberInput.extend(UserModel.changeRoleBody.shape))
  .handler(async ({ data: { orgId, id, role } }) =>
    callApi(organizationApi.changeMemberRole(orgId, id, { role }))
  )

export const removeMember = createServerFn({ method: 'POST' })
  .validator(memberInput)
  .handler(async ({ data: { orgId, id } }) =>
    callApi(organizationApi.removeMember(orgId, id))
  )

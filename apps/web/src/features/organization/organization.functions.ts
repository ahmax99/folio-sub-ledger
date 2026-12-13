import { createServerFn } from '@tanstack/react-start'

import { OrganizationModel, UserModel } from '@shared/config'

import { callApi } from '@/features/error/lib/handleApiError'

import * as organizationApi from './server/organization.server'

export const setupOrganization = createServerFn({ method: 'POST' })
  .validator(OrganizationModel.setupOrganizationBody)
  .handler(async ({ data }) => callApi(organizationApi.setupOrganization(data)))

export const fetchMembers = createServerFn().handler(async () =>
  callApi(organizationApi.listMembers())
)

export const changeMemberRole = createServerFn({ method: 'POST' })
  .validator(UserModel.userIdParams.extend(UserModel.changeRoleBody.shape))
  .handler(async ({ data: { id, role } }) =>
    callApi(organizationApi.changeMemberRole(id, { role }))
  )

export const removeMember = createServerFn({ method: 'POST' })
  .validator(UserModel.userIdParams)
  .handler(async ({ data: { id } }) =>
    callApi(organizationApi.removeMember(id))
  )

import { createServerFn } from '@tanstack/react-start'

import { OrganizationModel, UserModel } from '@shared/config'

import { handleApiError } from '@/features/error/lib/handleApiError'
import { catchAsyncError } from '@/features/error/utils/catchError'

import * as organizationApi from './server/organization.server'

export const setupOrganization = createServerFn({ method: 'POST' })
  .validator(OrganizationModel.setupOrganizationBody)
  .handler(async ({ data }) =>
    handleApiError(catchAsyncError(organizationApi.setupOrganization(data)))
  )

export const fetchMembers = createServerFn().handler(async () =>
  handleApiError(catchAsyncError(organizationApi.listMembers()))
)

export const changeMemberRole = createServerFn({ method: 'POST' })
  .validator(UserModel.userIdParams.extend(UserModel.changeRoleBody.shape))
  .handler(async ({ data: { id, role } }) =>
    handleApiError(
      catchAsyncError(organizationApi.changeMemberRole(id, { role }))
    )
  )

export const removeMember = createServerFn({ method: 'POST' })
  .validator(UserModel.userIdParams)
  .handler(async ({ data: { id } }) =>
    handleApiError(catchAsyncError(organizationApi.removeMember(id)))
  )

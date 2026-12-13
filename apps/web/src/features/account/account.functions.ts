import { createServerFn } from '@tanstack/react-start'

import { OrganizationModel, UserModel } from '@shared/config'

import { callApi } from '@/features/error/lib/handleApiError'

import * as accountApi from './server/account.server'

const { orgIdParams } = OrganizationModel

export const updateUser = createServerFn({ method: 'POST' })
  .validator(UserModel.updateUserBody.extend(orgIdParams.shape))
  .handler(async ({ data: { orgId, ...data } }) =>
    callApi(accountApi.updateUser(orgId, data))
  )

export const deleteUser = createServerFn({ method: 'POST' })
  .validator(orgIdParams)
  .handler(async ({ data: { orgId } }) => callApi(accountApi.deleteUser(orgId)))

export const fetchPresignedUrl = createServerFn()
  .validator(UserModel.uploadImageQuery.extend(orgIdParams.shape))
  .handler(async ({ data: { orgId, ...query } }) =>
    callApi(accountApi.fetchPresignedUrl(orgId, query))
  )

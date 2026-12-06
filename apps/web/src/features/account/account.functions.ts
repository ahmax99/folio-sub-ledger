import { createServerFn } from '@tanstack/react-start'

import { UserModel } from '@shared/config'

import { getMe } from '@/features/auth/server/user.server'
import { callApi } from '@/features/error/lib/handleApiError'

import * as accountApi from './server/account.server'

export const updateUser = createServerFn({ method: 'POST' })
  .validator(UserModel.updateUserBody)
  .handler(async ({ data }) =>
    callApi(getMe().then((user) => accountApi.updateUser(user.id, data)))
  )

export const deleteUser = createServerFn({ method: 'POST' }).handler(async () =>
  callApi(getMe().then((user) => accountApi.deleteUser(user.id)))
)

export const fetchPresignedUrl = createServerFn()
  .validator(UserModel.uploadImageQuery)
  .handler(async ({ data }) => callApi(accountApi.fetchPresignedUrl(data)))

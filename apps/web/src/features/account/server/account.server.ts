import type {
  UpdateUserBody,
  UploadImageQuery,
  UserIdParams
} from '@shared/config'

import { serverAuthApiClient } from '@/lib/serverApiClient.server'

// The UI ignores the updated/deleted row, so the response body isn't parsed.
export const updateUser = async (
  userId: UserIdParams['id'],
  data: UpdateUserBody
) => {
  await serverAuthApiClient.put(`users/${userId}`, {
    json: data,
    context: { route: '/api/v1/users/:id' }
  })
}

export const deleteUser = async (userId: UserIdParams['id']) => {
  await serverAuthApiClient.delete(`users/${userId}`, {
    context: { route: '/api/v1/users/:id' }
  })
}

export const fetchPresignedUrl = async (query: UploadImageQuery) =>
  serverAuthApiClient
    .get('users/presigned-url', {
      searchParams: query,
      context: { route: '/api/v1/users/presigned-url' }
    })
    .json<{ presignedUrl: string; publicUrl: string; key: string }>()

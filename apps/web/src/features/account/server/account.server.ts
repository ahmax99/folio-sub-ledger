import type {
  PresignedUpload,
  UpdateUserBody,
  UploadImageQuery
} from '@shared/config'

import { serverAuthApiClient } from '@/lib/serverApiClient.server'

// The UI ignores the updated/deleted row, so the response body isn't parsed.
export const updateUser = async (data: UpdateUserBody) => {
  await serverAuthApiClient.put('users/me', {
    json: data,
    context: { route: '/api/v1/users/me' }
  })
}

export const deleteUser = async () => {
  await serverAuthApiClient.delete('users/me', {
    context: { route: '/api/v1/users/me' }
  })
}

export const fetchPresignedUrl = async (query: UploadImageQuery) =>
  serverAuthApiClient
    .get('users/presigned-url', {
      searchParams: query,
      context: { route: '/api/v1/users/presigned-url' }
    })
    .json<PresignedUpload>()

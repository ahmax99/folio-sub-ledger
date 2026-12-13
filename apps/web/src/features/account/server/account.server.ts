import { ORG_ID_HEADER } from '@shared/config'
import type {
  OrgIdParams,
  PresignedUpload,
  SelfRemoval,
  UpdateUserBody,
  UploadImageQuery
} from '@shared/config'

import { serverAuthApiClient } from '@/lib/serverApiClient.server'

type OrgId = OrgIdParams['orgId']

// The UI ignores the updated row, so the response body isn't parsed.
export const updateUser = async (orgId: OrgId, data: UpdateUserBody) => {
  await serverAuthApiClient.put('users/me', {
    json: data,
    headers: { [ORG_ID_HEADER]: orgId },
    context: { route: '/api/v1/users/me' }
  })
}

// accountDeleted says whether the login went too (the caller's last firm).
export const deleteUser = async (orgId: OrgId) =>
  serverAuthApiClient
    .delete('users/me', {
      headers: { [ORG_ID_HEADER]: orgId },
      context: { route: '/api/v1/users/me' }
    })
    .json<SelfRemoval>()

export const fetchPresignedUrl = async (
  orgId: OrgId,
  query: UploadImageQuery
) =>
  serverAuthApiClient
    .get('users/presigned-url', {
      searchParams: query,
      headers: { [ORG_ID_HEADER]: orgId },
      context: { route: '/api/v1/users/presigned-url' }
    })
    .json<PresignedUpload>()

import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it, vi } from 'vite-plus/test'

import { getUserPermissions } from '@/modules/auth/permission.js'
import { organizationDb } from '@/modules/organizations/organization.db.js'
import { UserService } from '@/modules/users/user.service.js'
import { seedOwner } from '@/test/fixtures.js'

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn().mockResolvedValue('https://s3.example.com/signed')
}))

const query = { filename: 'my photo.png', contentType: 'image/png' }

describe('UserService.getAvatarUploadUrl', () => {
  // Every member can update themselves today, so no HTTP caller reaches this 403.
  it("returns FORBIDDEN and signs nothing when the ability cannot update the caller's own User", async () => {
    const owner = await seedOwner()
    const stranger = {
      id: uuidv7(),
      orgId: owner.orgId,
      role: 'ANALYST'
    } as const

    const result = await UserService.getAvatarUploadUrl(query, {
      member: owner,
      ability: getUserPermissions(stranger),
      db: organizationDb({ orgId: owner.orgId })
    })

    expect(result.isErr() && result.error.code).toBe('FORBIDDEN')
    expect(result.isErr() && result.error.message).toBe('Cannot upload files')
    expect(vi.mocked(getSignedUrl)).not.toHaveBeenCalled()
  })

  it('returns NOT_FOUND when the caller has no user record', async () => {
    const { orgId } = await seedOwner()
    const stranger = { id: uuidv7(), orgId, role: 'ANALYST' } as const

    const result = await UserService.getAvatarUploadUrl(query, {
      member: stranger,
      ability: getUserPermissions(stranger),
      db: organizationDb({ orgId })
    })

    expect(result.isErr() && result.error.code).toBe('NOT_FOUND')
  })

  it("returns a presigned URL and a key under the caller's row folder for a caller who can update themselves", async () => {
    const owner = await seedOwner()

    const result = await UserService.getAvatarUploadUrl(query, {
      member: owner,
      ability: getUserPermissions(owner),
      db: organizationDb({ orgId: owner.orgId })
    })

    expect(result.isOk() && result.value).toEqual({
      presignedUrl: 'https://s3.example.com/signed',
      key: expect.stringMatching(
        new RegExp(`^account/${owner.id}/\\d+-my_photo\\.png$`)
      )
    })
  })
})

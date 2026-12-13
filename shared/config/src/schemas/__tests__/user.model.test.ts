import { describe, expect, it } from 'vite-plus/test'

import { UserModel } from '../user.model.js'

// What GET /users/me puts on the wire for an Owner without an avatar.
const wireUser = {
  id: '0190a5c0-0000-7000-8000-000000000001',
  orgId: '0190a5c0-0000-7000-8000-000000000002',
  organization: {
    id: '0190a5c0-0000-7000-8000-000000000002',
    name: 'Acme Books'
  },
  cognitoSub: 'sub-1',
  email: 'owner@example.com',
  name: 'Owner',
  imagePath: null,
  role: 'OWNER',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z'
}

describe('UserModel.user', () => {
  it('accepts the /users/me JSON for a user without an image', () => {
    expect(UserModel.user.safeParse(wireUser).success).toBe(true)
  })

  it('rejects a Date for createdAt, because the schema describes JSON', () => {
    const parsed = UserModel.user.safeParse({
      ...wireUser,
      createdAt: new Date(wireUser.createdAt)
    })

    expect(parsed.success).toBe(false)
  })

  it('rejects a missing imagePath', () => {
    const { imagePath: _imagePath, ...withoutImagePath } = wireUser

    expect(UserModel.user.safeParse(withoutImagePath).success).toBe(false)
  })
})

describe('UserModel.presignedUpload', () => {
  const upload = {
    presignedUrl: 'https://bucket.s3.amazonaws.com/account/1-a.png?sig=1',
    key: 'account/1-a.png'
  }

  it('accepts a presigned URL and a key', () => {
    expect(UserModel.presignedUpload.safeParse(upload).success).toBe(true)
  })

  it('strips a publicUrl it no longer describes', () => {
    const parsed = UserModel.presignedUpload.safeParse({
      ...upload,
      publicUrl: 'http://localhost/api/v1/images/account/1-a.png'
    })

    expect(parsed.data).toEqual(upload)
  })

  it('rejects a presignedUrl that is not a URL', () => {
    const parsed = UserModel.presignedUpload.safeParse({
      ...upload,
      presignedUrl: 'not a url'
    })

    expect(parsed.success).toBe(false)
  })
})

describe('UserModel.selfRemoval', () => {
  it('requires a boolean accountDeleted', () => {
    expect(UserModel.selfRemoval.safeParse({}).success).toBe(false)
    expect(
      UserModel.selfRemoval.safeParse({ accountDeleted: false }).success
    ).toBe(true)
  })
})

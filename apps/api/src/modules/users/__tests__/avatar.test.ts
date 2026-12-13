import { DeleteObjectCommand } from '@aws-sdk/client-s3'
import { describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/error/utils/captureError.js'
import { s3Client } from '@/lib/s3.js'
import { userController } from '@/modules/users/user.controller.js'
import { ownerPrisma } from '@/test/db.js'
import { addAnalyst, seedOwner, send } from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn().mockResolvedValue('https://s3.example.com/signed')
}))

// vi.mocked only reads the mock's calls; send is never invoked unbound.
// oxlint-disable-next-line typescript/unbound-method
const s3Send = vi.mocked(s3Client.send)

const put = (path: string, body: unknown, token: Token = 'test-token') =>
  send(userController, 'PUT', path, { token, body })

const deletedKeys = () =>
  s3Send.mock.calls
    .map(([command]) => command)
    .filter((command) => command instanceof DeleteObjectCommand)
    .map((command) => command.input.Key)

const imagePathOf = async (id: string) =>
  (await ownerPrisma.user.findUniqueOrThrow({ where: { id } })).imagePath

const withPhoto = (id: string, imagePath: string) =>
  ownerPrisma.user.update({ where: { id }, data: { imagePath } })

describe('avatar keys', () => {
  it('GET /users/presigned-url returns a key under account/<caller row id>/', async () => {
    const owner = await seedOwner()

    const res = await send(
      userController,
      'GET',
      '/users/presigned-url?filename=my photo.png&contentType=image/png',
      { token: 'test-token' }
    )

    expect(res.status).toBe(200)
    expect((await res.json()).key).toMatch(
      new RegExp(`^account/${owner.id}/\\d+-my_photo\\.png$`)
    )
  })

  it("PUT /users/me with an imagePath under the caller's prefix returns 200 and stores it", async () => {
    const owner = await seedOwner()
    const key = `account/${owner.id}/1-a.png`

    const res = await put('/users/me', { imagePath: key })

    expect(res.status).toBe(200)
    expect(await imagePathOf(owner.id)).toBe(key)
  })

  it.each([
    ["another member's prefix", (other: string) => `account/${other}/1-a.png`],
    ['a legacy flat key', () => 'account/123-a.png'],
    ['a path outside account/', () => 'reports/1-a.png'],
    ['a parent-directory segment', () => 'account/../x.png']
  ])(
    'PUT /users/me with %s returns 400 and leaves imagePath unchanged',
    async (_case, keyFor) => {
      const owner = await seedOwner()
      const analyst = await addAnalyst(owner.orgId)

      const res = await put('/users/me', { imagePath: keyFor(analyst.id) })

      expect(res.status).toBe(400)
      expect(await imagePathOf(owner.id)).toBeNull()
    }
  )

  it("PUT /users/:id by an Owner with the Owner's own prefix returns 400: it must be the target's", async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)

    const res = await put(`/users/${analyst.id}`, {
      imagePath: `account/${owner.id}/1-a.png`
    })

    expect(res.status).toBe(400)
    expect(await imagePathOf(analyst.id)).toBeNull()
  })
})

describe('replacing a photo', () => {
  it('PUT /users/me with a new photo deletes the previous key after the update', async () => {
    const owner = await seedOwner()
    await withPhoto(owner.id, `account/${owner.id}/1-old.png`)

    const res = await put('/users/me', {
      imagePath: `account/${owner.id}/2-new.png`
    })

    expect(res.status).toBe(200)
    expect(deletedKeys()).toEqual([`account/${owner.id}/1-old.png`])
    expect(await imagePathOf(owner.id)).toBe(`account/${owner.id}/2-new.png`)
  })

  it('PUT /users/me replacing a legacy flat key deletes it', async () => {
    const owner = await seedOwner()
    await withPhoto(owner.id, 'account/123-old.png')

    await put('/users/me', { imagePath: `account/${owner.id}/2-new.png` })

    expect(deletedKeys()).toEqual(['account/123-old.png'])
  })

  it.each([
    [
      'the same imagePath',
      (id: string) => ({ imagePath: `account/${id}/1-old.png` })
    ],
    ['only a name', () => ({ name: 'Renamed' })]
  ])('PUT /users/me with %s deletes nothing', async (_case, bodyFor) => {
    const owner = await seedOwner()
    await withPhoto(owner.id, `account/${owner.id}/1-old.png`)

    const res = await put('/users/me', bodyFor(owner.id))

    expect(res.status).toBe(200)
    expect(deletedKeys()).toEqual([])
  })

  it("never deletes a stored key that is not the row's own", async () => {
    const owner = await seedOwner()
    await withPhoto(owner.id, 'reports/someone-else.png')

    await put('/users/me', { imagePath: `account/${owner.id}/2-new.png` })

    expect(deletedKeys()).toEqual([])
  })

  it("PUT /users/:id by an Owner replacing a member's photo deletes the member's previous key", async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    await withPhoto(analyst.id, `account/${analyst.id}/1-old.png`)

    await put(`/users/${analyst.id}`, {
      imagePath: `account/${analyst.id}/2-new.png`
    })

    expect(deletedKeys()).toEqual([`account/${analyst.id}/1-old.png`])
  })

  it('returns 200 and reports to Sentry when the S3 delete rejects', async () => {
    const owner = await seedOwner()
    await withPhoto(owner.id, `account/${owner.id}/1-old.png`)
    s3Send.mockRejectedValueOnce(new Error('S3 down') as never)

    const res = await put('/users/me', {
      imagePath: `account/${owner.id}/2-new.png`
    })

    expect(res.status).toBe(200)
    expect(captureError).toHaveBeenCalledWith(expect.any(Error))
    expect(await imagePathOf(owner.id)).toBe(`account/${owner.id}/2-new.png`)
  })

  it('a refused update deletes nothing', async () => {
    const owner = await seedOwner()
    await withPhoto(owner.id, `account/${owner.id}/1-old.png`)

    await put('/users/me', { imagePath: 'account/123-a.png' })

    expect(deletedKeys()).toEqual([])
  })
})

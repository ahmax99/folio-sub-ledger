import { describe, expect, it, vi } from 'vite-plus/test'

import { s3Client } from '@/lib/s3.js'
import { imageController } from '@/modules/images/image.controller.js'
import { send } from '@/test/fixtures.js'

// vi.mocked only reads the mock's calls; send is never invoked unbound.
// oxlint-disable-next-line typescript/unbound-method
const s3Send = vi.mocked(s3Client.send)

describe('image controller', () => {
  it('streams the S3 object with one-day cache headers', async () => {
    const lastModified = new Date('2026-11-01T00:00:00Z')
    s3Send.mockResolvedValueOnce({
      Body: new TextEncoder().encode('image-bytes'),
      ContentType: 'image/png',
      ContentLength: 11,
      ETag: '"abc"',
      LastModified: lastModified
    } as never)

    const res = await send(imageController, 'GET', '/images/account/a.png')

    expect(res.status).toBe(200)
    expect(await res.text()).toBe('image-bytes')
    expect(Object.fromEntries(res.headers)).toMatchObject({
      'content-type': 'image/png',
      'cache-control': 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
      'content-length': '11',
      etag: '"abc"',
      'last-modified': lastModified.toUTCString()
    })
  })

  it('streams a photo under a per-row folder', async () => {
    s3Send.mockResolvedValueOnce({
      Body: new TextEncoder().encode('bytes'),
      ContentType: 'image/png'
    } as never)

    const res = await send(
      imageController,
      'GET',
      '/images/account/0193a000-0000-7000-8000-000000000001/1-a.png'
    )

    expect(res.status).toBe(200)
    expect(await res.text()).toBe('bytes')
  })

  it.each([
    ['no content type', undefined],
    ['an SVG, which can carry script', 'image/svg+xml'],
    ['HTML', 'text/html']
  ])('sends %s as a binary content type', async (_case, ContentType) => {
    s3Send.mockResolvedValueOnce({
      Body: new TextEncoder().encode('bytes'),
      ContentType
    } as never)

    const res = await send(imageController, 'GET', '/images/account/a.bin')

    expect(res.headers.get('content-type')).toBe('application/octet-stream')
  })

  it.each(['uploads/statement.csv', 'accounts/a.png'])(
    'returns 404 for %s, outside account/, without reading S3',
    async (key) => {
      s3Send.mockClear()

      const res = await send(imageController, 'GET', `/images/${key}`)

      expect(res.status).toBe(404)
      expect(await res.json()).toMatchObject({
        error: { message: expect.any(String) }
      })
      expect(s3Send).not.toHaveBeenCalled()
    }
  )

  it('returns 404 when S3 has no body for the key', async () => {
    s3Send.mockResolvedValueOnce({} as never)

    const res = await send(
      imageController,
      'GET',
      '/images/account/missing.png'
    )

    expect(res.status).toBe(404)
  })

  it('returns 500 when S3 fails', async () => {
    s3Send.mockRejectedValueOnce(new Error('S3 unavailable') as never)

    const res = await send(imageController, 'GET', '/images/account/a.png')

    expect(res.status).toBe(500)
  })

  it.each([
    ['an empty path', '/images/'],
    ['a leading slash', '/images//etc/passwd'],
    ['an encoded parent segment', '/images/account/%2e%2e%2fadmin'],
    ['an empty segment', '/images/account//a.png']
  ])('returns 400 with an ErrorBody for %s', async (_case, path) => {
    s3Send.mockClear()

    const res = await send(imageController, 'GET', path)

    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({
      error: { message: 'Invalid request' }
    })
    expect(s3Send).not.toHaveBeenCalled()
  })
})

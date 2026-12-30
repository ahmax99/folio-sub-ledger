import { openapi } from '@elysiajs/openapi'
import { IMAGE_CACHE_CONTROL, MediaModel } from '@shared/config'
import { Elysia } from 'elysia'

import { errorHandler } from '@/error/lib/errorHandler.js'
import { handleApiError } from '@/error/utils/handleApiError.js'
import { imagePlugin } from '@/modules/images/image.plugin.js'

const setImageResponseHeaders = (
  headers: Record<string, string | number>,
  result: {
    contentType: string
    contentLength?: number | undefined
    etag?: string | undefined
    lastModified?: Date | undefined
  }
) => {
  headers['Content-Type'] = result.contentType
  headers['Cache-Control'] = IMAGE_CACHE_CONTROL
  headers['X-Content-Type-Options'] = 'nosniff'

  if (result.contentLength)
    headers['Content-Length'] = result.contentLength.toString()
  if (result.etag) headers.ETag = result.etag
  if (result.lastModified)
    headers['Last-Modified'] = result.lastModified.toUTCString()
}

export const imageController = new Elysia({ prefix: '/images' })
  .use(imagePlugin)
  .use(errorHandler)
  .use(openapi())
  .get(
    '/*',
    async ({ params, imageService, set }) => {
      const result = await handleApiError(imageService.getImage(params['*']))

      setImageResponseHeaders(set.headers, result)

      return result.body
    },
    {
      params: MediaModel.imageParams,
      detail: {
        summary: 'Get a profile photo from S3',
        description:
          'Streams a public profile photo. Only keys under account/ are served; any other key returns 404.',
        tags: ['Images']
      }
    }
  )

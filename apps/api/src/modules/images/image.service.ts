import { GetObjectCommand } from '@aws-sdk/client-s3'
import { AppError, isPublicImageKey } from '@shared/config'
import { err, errAsync, ok } from 'neverthrow'

import { env } from '@/config/env.js'
import { catchAsyncError } from '@/error/utils/catchError.js'
import { s3Client } from '@/lib/s3.js'

// Raster types only: an SVG or HTML object served with its own type could run script on our origin.
const SERVED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif'
])

const notFound = () => new AppError('NOT_FOUND', 'Image not found')

export const ImageService = {
  getImage: (imagePath: string) => {
    // Out-of-scope keys look missing, so the route cannot probe the bucket.
    if (!isPublicImageKey(imagePath)) return errAsync(notFound())

    return catchAsyncError(
      s3Client.send(
        new GetObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: imagePath })
      )
    ).andThen(({ Body, ContentType, ...response }) =>
      Body
        ? ok({
            body: Body,
            contentType:
              ContentType && SERVED_IMAGE_TYPES.has(ContentType)
                ? ContentType
                : 'application/octet-stream',
            contentLength: response.ContentLength,
            lastModified: response.LastModified,
            etag: response.ETag
          })
        : err(notFound())
    )
  }
}

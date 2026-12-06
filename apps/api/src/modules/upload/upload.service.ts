import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

import { env } from '@/config/env.js'
import { SIGNED_URL_EXPIRATION } from '@/constants/index.js'
import { catchAsyncError } from '@/error/utils/catchError.js'
import { s3Client } from '@/lib/s3.js'
import { sanitizeFilename } from '@/utils/sanitizeFilename.js'

export const UploadService = {
  getPresignedUrl: (folder: string, filename: string, contentType: string) => {
    const key = `${folder}/${Date.now()}-${sanitizeFilename(filename)}`

    return catchAsyncError(
      getSignedUrl(
        s3Client,
        new PutObjectCommand({
          Bucket: env.S3_BUCKET_NAME,
          Key: key,
          ContentType: contentType
        }),
        { expiresIn: SIGNED_URL_EXPIRATION }
      )
    ).map((presignedUrl) => ({ presignedUrl, key }))
  }
}

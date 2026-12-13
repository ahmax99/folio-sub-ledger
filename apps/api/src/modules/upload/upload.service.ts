import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { avatarPrefix, isLegacyAvatarKey } from '@shared/config'
import { okAsync, ResultAsync } from 'neverthrow'

import { env } from '@/config/env.js'
import { SIGNED_URL_EXPIRATION } from '@/constants/index.js'
import { catchAsyncError } from '@/error/utils/catchError.js'
import { s3Client } from '@/lib/s3.js'
import { sanitizeFilename } from '@/utils/sanitizeFilename.js'

type AvatarOwner = { id: string; imagePath: string | null }

// Only a key in the row's own folder, or a legacy flat key it still points at, is the row's to delete.
const ownedAvatarKey = ({ id, imagePath }: AvatarOwner) =>
  imagePath &&
  (imagePath.startsWith(avatarPrefix(id)) || isLegacyAvatarKey(imagePath))
    ? imagePath
    : null

export const UploadService = {
  // prefix ends in '/'.
  getPresignedUrl: (prefix: string, filename: string, contentType: string) => {
    const key = `${prefix}${Date.now()}-${sanitizeFilename(filename)}`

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
  },

  // Deletes each row's own photo; never fails: a failed delete is reported to Sentry and leaves an orphan.
  deleteAvatars: (rows: AvatarOwner[]) =>
    ResultAsync.combine(
      rows
        .map(ownedAvatarKey)
        .filter((key) => key !== null)
        .map((Key) =>
          catchAsyncError(
            s3Client.send(
              new DeleteObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key })
            )
          ).orElse(() => okAsync(undefined))
        )
    ).map(() => undefined)
}

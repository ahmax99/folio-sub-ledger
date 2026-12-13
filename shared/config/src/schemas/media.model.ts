import { z } from 'zod'

const IMAGE_PATH = /^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/

// Public by design: only profile photos live here (docs/decisions/2026-12-13-public-avatar-reads-account-prefix-only.md).
const PUBLIC_IMAGE_PREFIX = 'account/'

const imagePath = z.string().min(1).max(1024).regex(IMAGE_PATH)

export const MediaModel = {
  imagePath,
  imageQuery: z.object({ path: imagePath }),
  imageParams: z.object({ '*': imagePath })
}

export const isPublicImageKey = (key: string) =>
  key.startsWith(PUBLIC_IMAGE_PREFIX)

export type ImageQuery = z.infer<typeof MediaModel.imageQuery>

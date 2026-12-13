import { z } from 'zod'

const IMAGE_PATH = /^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/

// Public by design; adding a prefix needs a new ADR (docs/decisions/2026-12-13-public-avatar-reads-account-prefix-only.md).
const PUBLIC_IMAGE_PREFIXES = ['account/']

const imagePath = z.string().min(1).max(1024).regex(IMAGE_PATH)

export const MediaModel = {
  imagePath,
  imageQuery: z.object({ path: imagePath }),
  imageParams: z.object({ '*': imagePath })
}

export const isPublicImageKey = (key: string) =>
  PUBLIC_IMAGE_PREFIXES.some((prefix) => key.startsWith(prefix))

// Each users row uploads under its own folder, so a key proves whose photo it is (docs/decisions/2026-12-13-avatar-keys-per-member-row.md).
export const avatarPrefix = (memberId: string) => `account/${memberId}/`

// Keys from before per-row folders: deleted when a row still points at one, never accepted as a new value.
export const isLegacyAvatarKey = (key: string) =>
  /^account\/\d+-[^/]+$/.test(key)

export type ImageQuery = z.infer<typeof MediaModel.imageQuery>

import { z } from 'zod'

import { MediaModel } from './media.model.js'
import { OrganizationModel } from './organization.model.js'

const memberListItem = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: OrganizationModel.role
})

export const UserModel = {
  memberListItem,
  memberList: z.array(memberListItem),
  user: z.object({
    id: z.uuid(),
    orgId: z.uuid(),
    organization: OrganizationModel.organization,
    cognitoSub: z.string(),
    email: z.email(),
    name: z.string(),
    imagePath: z.string().nullable(),
    role: OrganizationModel.role,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime()
  }),
  userIdParams: z.object({
    id: z.uuid()
  }),
  // Strict so a role sent here is rejected: role changes go through changeRoleBody.
  updateUserBody: z.strictObject({
    name: z.string().exactOptional(),
    imagePath: MediaModel.imagePath.exactOptional()
  }),
  changeRoleBody: z.object({
    role: OrganizationModel.role
  }),
  uploadImageQuery: z.object({
    filename: z.preprocess(
      (val) => (Array.isArray(val) ? val.join('') : val),
      z.string().min(1).max(255)
    ),
    contentType: z.preprocess(
      (val) => (Array.isArray(val) ? (val as unknown[])[0] : val),
      z.string().regex(/^image\//)
    )
  }),
  selfRemoval: z.object({ accountDeleted: z.boolean() }),
  presignedUpload: z.object({
    presignedUrl: z.url(),
    key: z.string()
  })
}

export type User = z.infer<typeof UserModel.user>
export type MemberListItem = z.infer<typeof UserModel.memberListItem>
export type MemberList = z.infer<typeof UserModel.memberList>
export type UserIdParams = z.infer<typeof UserModel.userIdParams>
export type UpdateUserBody = z.infer<typeof UserModel.updateUserBody>
export type ChangeRoleBody = z.infer<typeof UserModel.changeRoleBody>
export type UploadImageQuery = z.infer<typeof UserModel.uploadImageQuery>
export type SelfRemoval = z.infer<typeof UserModel.selfRemoval>
export type PresignedUpload = z.infer<typeof UserModel.presignedUpload>

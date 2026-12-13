import { fromTypes, openapi } from '@elysiajs/openapi'
import { UserModel } from '@shared/config'
import { Elysia } from 'elysia'

import { errorHandler } from '@/error/lib/errorHandler.js'
import { handleApiError } from '@/error/utils/handleApiError.js'
import { organizationPlugin } from '@/modules/organizations/organization.plugin.js'
import { userPlugin } from '@/modules/users/user.plugin.js'

export const userController = new Elysia({ prefix: '/users' })
  .use(organizationPlugin)
  .use(userPlugin)
  .use(errorHandler)
  .use(openapi({ references: fromTypes() }))
  .get(
    '/',
    async ({ org, userService, set }) => {
      set.headers['cache-control'] = 'private, no-store'

      return handleApiError(userService.listMembers(org))
    },
    {
      organization: true,
      response: { 200: UserModel.memberList },
      detail: {
        summary: "List the caller's firm members",
        description:
          "Retrieve the id, name, email and role of every member of the caller's firm",
        tags: ['Users']
      }
    }
  )
  .get(
    '/:id',
    async ({ params, org, userService }) =>
      handleApiError(userService.getById(params.id, org)),
    {
      params: UserModel.userIdParams,
      organization: true,
      response: { 200: UserModel.memberListItem },
      detail: {
        summary: 'Get user by ID',
        description: 'Retrieve a specific user by their unique identifier',
        tags: ['Users']
      }
    }
  )
  .get(
    '/me',
    async ({ org, userService }) => handleApiError(userService.getProfile(org)),
    {
      organization: true,
      response: { 200: UserModel.user },
      detail: {
        summary: 'Get current user',
        description: 'Retrieve the authenticated user profile',
        tags: ['Users']
      }
    }
  )
  .get(
    '/presigned-url',
    async ({ query, org, userService }) =>
      handleApiError(userService.getAvatarUploadUrl(query, org)),
    {
      query: UserModel.uploadImageQuery,
      organization: true,
      response: { 200: UserModel.presignedUpload },
      detail: {
        summary: 'Get presigned URL for profile image upload',
        description:
          'Generate a presigned S3 URL for uploading user profile images',
        tags: ['Users']
      }
    }
  )
  .put(
    '/me',
    async ({ body, org, userService }) =>
      handleApiError(userService.updateSelf(body, org)),
    {
      body: UserModel.updateUserBody,
      organization: true,
      response: { 200: UserModel.memberListItem },
      detail: {
        summary: 'Update the current user',
        description: "Update the caller's own name or profile photo",
        tags: ['Users']
      }
    }
  )
  .put(
    '/:id',
    async ({ params, body, org, userService }) =>
      handleApiError(userService.update(params.id, body, org)),
    {
      params: UserModel.userIdParams,
      body: UserModel.updateUserBody,
      organization: true,
      response: { 200: UserModel.memberListItem },
      detail: {
        summary: 'Update a user',
        description: 'Update an existing user by ID',
        tags: ['Users']
      }
    }
  )
  .patch(
    '/:id/role',
    async ({ params, body, org, membershipService }) =>
      handleApiError(membershipService.changeRole(params.id, body, org)),
    {
      params: UserModel.userIdParams,
      body: UserModel.changeRoleBody,
      organization: true,
      response: { 200: UserModel.memberListItem },
      detail: {
        summary: "Change a member's role",
        description:
          "Set a member of the caller's firm to Owner, Analyst or Reviewer. Owners only; refused if it would leave the firm without an Owner",
        tags: ['Users']
      }
    }
  )
  .delete(
    '/me',
    async ({ user, org, membershipService }) =>
      handleApiError(
        membershipService
          .removeSelf(org, user.cognitoSub)
          .map(({ accountDeleted }) => ({ accountDeleted }))
      ),
    {
      organization: true,
      response: { 200: UserModel.selfRemoval },
      detail: {
        summary: 'Leave the active firm',
        description:
          'Remove the caller from the X-Org-Id firm. Their sign-in account is deleted only when it was their last firm (accountDeleted). Refused if it would leave the firm without an Owner',
        tags: ['Users']
      }
    }
  )
  .delete(
    '/:id',
    async ({ params, org, membershipService }) =>
      handleApiError(
        membershipService.remove(params.id, org).map(({ member }) => member)
      ),
    {
      params: UserModel.userIdParams,
      organization: true,
      response: { 200: UserModel.memberListItem },
      detail: {
        summary: 'Remove a member',
        description:
          "Remove a member from the caller's firm. Their sign-in account and their other firms stay. Owners remove anyone; others only themselves. Refused if it would leave the firm without an Owner",
        tags: ['Users']
      }
    }
  )

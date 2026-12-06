import { subject } from '@casl/ability'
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
    async ({ db, ability, userService, set }) => {
      set.headers['cache-control'] = 'private, no-store'

      return handleApiError(userService.listMembers(db, ability))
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
    async ({ params, db, ability, userService }) =>
      handleApiError(userService.getById(params.id, db, ability)),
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
    async ({ user, db, userService }) =>
      handleApiError(userService.getProfile(user.cognitoSub, db)),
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
    async ({ request, query, user, db, ability, userService, uploadService }) =>
      handleApiError(
        userService
          .getMe(user.cognitoSub, db)
          .andThen((self) =>
            uploadService.getPresignedUrl(
              'account',
              request,
              query.filename,
              query.contentType,
              ability.can('update', subject('User', self))
            )
          )
      ),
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
    '/:id',
    async ({ params, body, db, ability, userService }) =>
      handleApiError(userService.update(params.id, body, db, ability)),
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
    async ({ params, body, member, db, ability, membershipService }) =>
      handleApiError(
        membershipService.changeRole(params.id, body, member, db, ability)
      ),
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
    '/:id',
    async ({ params, member, db, ability, membershipService }) =>
      handleApiError(membershipService.remove(params.id, member, db, ability)),
    {
      params: UserModel.userIdParams,
      organization: true,
      response: { 200: UserModel.memberListItem },
      detail: {
        summary: 'Remove a member',
        description:
          "Remove a member from the caller's firm and delete their sign-in account. Owners remove anyone; others only themselves. Refused if it would leave the firm without an Owner",
        tags: ['Users']
      }
    }
  )

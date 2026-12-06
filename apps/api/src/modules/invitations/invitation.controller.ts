import { fromTypes, openapi } from '@elysiajs/openapi'
import { InvitationModel } from '@shared/config'
import { Elysia } from 'elysia'

import { errorHandler } from '@/error/lib/errorHandler.js'
import { handleApiError } from '@/error/utils/handleApiError.js'
import { invitationPlugin } from '@/modules/invitations/invitation.plugin.js'
import { organizationPlugin } from '@/modules/organizations/organization.plugin.js'

export const invitationController = new Elysia({ prefix: '/invitations' })
  .use(organizationPlugin)
  .use(invitationPlugin)
  .use(errorHandler)
  .use(openapi({ references: fromTypes() }))
  .post(
    '/',
    async ({ body, member, db, ability, invitationService, set }) => {
      const created = await handleApiError(
        invitationService.create(body, member, db, ability)
      )
      set.status = 201
      set.headers['cache-control'] = 'private, no-store'

      return created
    },
    {
      body: InvitationModel.createInvitationBody,
      organization: true,
      response: { 201: InvitationModel.createdInvitation },
      detail: {
        summary: 'Invite a member to the caller firm',
        description:
          'Owner only. Creates an invitation for an email and a role, replacing a pending one for the same email, and returns the single-use token for the invitation email.',
        tags: ['Invitations']
      }
    }
  )
  .get(
    '/',
    async ({ member, db, ability, invitationService, set }) => {
      set.headers['cache-control'] = 'private, no-store'

      return handleApiError(invitationService.listPending(member, db, ability))
    },
    {
      organization: true,
      response: { 200: InvitationModel.invitationList },
      detail: {
        summary: "List the caller firm's pending invitations",
        description:
          'Owner only. Pending, unexpired invitations, newest first.',
        tags: ['Invitations']
      }
    }
  )
  .delete(
    '/:id',
    async ({ params, member, db, ability, invitationService }) => {
      await handleApiError(
        invitationService.revoke(params.id, member, db, ability)
      )

      return new Response(null, { status: 204 })
    },
    {
      params: InvitationModel.invitationIdParams,
      organization: true,
      detail: {
        summary: 'Revoke a pending invitation',
        description:
          "Owner only. Another firm's invitation returns 404, the same as an unknown id.",
        tags: ['Invitations']
      }
    }
  )
  .post(
    '/lookup',
    async ({ body, invitationService, set }) => {
      set.headers['referrer-policy'] = 'no-referrer'
      set.headers['cache-control'] = 'no-store'

      return handleApiError(invitationService.lookup(body.token))
    },
    {
      body: InvitationModel.invitationTokenBody,
      response: { 200: InvitationModel.invitationLanding },
      detail: {
        summary: 'Read an invitation by its token',
        description:
          'Public. Returns the firm name, role and expiry of a usable invitation. Every unusable token gets the same 404. The token travels only in the body.',
        tags: ['Invitations']
      }
    }
  )
  .post(
    '/accept',
    async ({ body, user, invitationService, set }) => {
      set.headers['referrer-policy'] = 'no-referrer'
      set.headers['cache-control'] = 'no-store'

      return handleApiError(invitationService.accept(body.token, user))
    },
    {
      body: InvitationModel.invitationTokenBody,
      // auth, not organization: the invitee has no row in the inviting firm yet.
      auth: true,
      response: { 200: InvitationModel.acceptedInvitation },
      detail: {
        summary: 'Accept an invitation',
        description:
          'Joins the caller to the invitation firm with the invited role. Refused when the verified email does not match, or when the caller is already a member of that firm.',
        tags: ['Invitations']
      }
    }
  )

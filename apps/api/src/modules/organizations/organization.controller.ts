import { fromTypes, openapi } from '@elysiajs/openapi'
import { OrganizationModel } from '@shared/config'
import { Elysia } from 'elysia'

import { errorHandler } from '@/error/lib/errorHandler.js'
import { handleApiError } from '@/error/utils/handleApiError.js'
import { organizationPlugin } from '@/modules/organizations/organization.plugin.js'

export const organizationController = new Elysia({ prefix: '/organizations' })
  .use(organizationPlugin)
  .use(errorHandler)
  .use(openapi({ references: fromTypes() }))
  .get(
    '/',
    async ({ user, set, organizationService }) => {
      set.headers['cache-control'] = 'private, no-store'

      return handleApiError(organizationService.listFirmsOf(user.cognitoSub))
    },
    {
      auth: true,
      response: { 200: OrganizationModel.firmList },
      detail: {
        summary: "List the caller's firms",
        description:
          "The firms the caller belongs to, with the caller's role in each. Never lists another person's firms.",
        tags: ['Organizations']
      }
    }
  )
  .post(
    '/switch',
    async ({ body, user, org, organizationService }) => {
      await handleApiError(
        organizationService.recordSwitch(body.fromOrgId, user.cognitoSub, org)
      )

      return new Response(null, { status: 204 })
    },
    {
      body: OrganizationModel.firmSwitchBody,
      organization: true,
      detail: {
        summary: 'Record a firm switch',
        description:
          'Writes the firm-switch audit line: the X-Org-Id firm is the destination, fromOrgId the firm the caller left.',
        tags: ['Organizations']
      }
    }
  )
  .post(
    '/',
    async ({ body, user, org, organizationService }) =>
      handleApiError(
        organizationService.setupOrganization(user, org.member, body)
      ),
    {
      body: OrganizationModel.setupOrganizationBody,
      organization: true,
      detail: {
        summary: "Set up the caller's firm",
        description:
          'Creates the caller as the Owner of a new organization. Identity comes from the JWT. Idempotent - returns the existing organization if the caller already has one.',
        tags: ['Organizations']
      }
    }
  )

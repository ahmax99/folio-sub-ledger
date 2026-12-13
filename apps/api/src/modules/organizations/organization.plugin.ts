import {
  AppError,
  MEMBER_MESSAGES,
  ORG_ID_HEADER,
  OrganizationModel
} from '@shared/config'
import { Elysia } from 'elysia'
import { errAsync } from 'neverthrow'

import { addMemberToRequestContext } from '@/config/requestContext.js'
import { handleApiError } from '@/error/utils/handleApiError.js'
import type { AppAbility } from '@/lib/casl-prisma.js'
import { authPlugin } from '@/modules/auth/auth.plugin.js'
import { getUserPermissions, type Member } from '@/modules/auth/permission.js'
import {
  type OrganizationDb,
  organizationDb
} from '@/modules/organizations/organization.db.js'
import { OrganizationService } from '@/modules/organizations/organization.service.js'

// The caller's row in the request's active firm (X-Org-Id); services take it whole.
export interface OrgContext {
  member: Member | null
  ability: AppAbility
  db: OrganizationDb
}

export const organizationPlugin = new Elysia({ name: 'organization-plugin' })
  .use(authPlugin)
  .decorate({ organizationService: OrganizationService })
  .macro('organization', {
    auth: true,
    async resolve({ user, headers }) {
      const header = headers[ORG_ID_HEADER]
      const orgId = OrganizationModel.orgId.safeParse(header ?? undefined)
      if (header !== undefined && !orgId.success)
        await handleApiError(
          errAsync(new AppError('BAD_REQUEST', MEMBER_MESSAGES.firmNotFound))
        )
      const member = await handleApiError(
        OrganizationService.resolveMember(user.cognitoSub, orgId.data)
      )
      if (member) addMemberToRequestContext(member)

      return {
        org: {
          member,
          ability: getUserPermissions(member),
          db: organizationDb(
            member ? { orgId: member.orgId } : { cognitoSub: user.cognitoSub }
          )
        } satisfies OrgContext
      }
    }
  })

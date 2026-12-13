import { Elysia } from 'elysia'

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

// What an organization-scoped route knows about its caller; services take it whole.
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
    async resolve({ user }) {
      const member = await handleApiError(
        OrganizationService.resolveMember(user.cognitoSub, undefined)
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

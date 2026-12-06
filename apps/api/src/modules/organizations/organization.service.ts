import { type SetupOrganizationBody, AppError } from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'
import { v7 as uuidv7 } from 'uuid'

import type { AuthUser } from '@/modules/auth/auth.plugin.js'
import type { Member } from '@/modules/auth/permission.js'
import { organizationDb } from '@/modules/organizations/organization.db.js'
import { accessLogger } from '@/modules/users/accessLog.js'

type Identity = Pick<AuthUser, 'cognitoSub' | 'email' | 'name'>

const select = { id: true, name: true }

export const OrganizationService = {
  findMember: (cognitoSub: Identity['cognitoSub']) =>
    organizationDb({ cognitoSub }).run((tx) =>
      tx.user.findUnique({
        where: { cognitoSub },
        select: { id: true, orgId: true, role: true }
      })
    ),

  // A caller with no member has no firm yet.
  findOrganizationOf: (member: Member | null) =>
    member
      ? organizationDb({ orgId: member.orgId }).run((tx) =>
          tx.organization.findUnique({ where: { id: member.orgId }, select })
        )
      : okAsync(null),

  createOrganization: (
    { cognitoSub, email, name }: Identity,
    { name: organizationName }: SetupOrganizationBody
  ) => {
    const orgId = uuidv7()
    const memberId = uuidv7()

    return organizationDb({ orgId })
      .run(async (tx) => {
        const organization = await tx.organization.create({
          data: { id: orgId, name: organizationName },
          select
        })
        const { count } = await tx.user.createMany({
          data: { id: memberId, cognitoSub, email, name, role: 'OWNER', orgId },
          skipDuplicates: true
        })
        if (count) return organization
        await tx.organization.delete({ where: { id: orgId } })

        return null
      })
      .mapErr(() => new AppError('INTERNAL_ERROR', 'Firm setup failed'))
      .andThen((organization) =>
        organization
          ? okAsync(organization).andTee(() =>
              accessLogger(
                'provision',
                memberId,
                { id: memberId, orgId, role: 'OWNER' },
                'OWNER'
              )('SUCCESS')
            )
          : OrganizationService.findMember(cognitoSub)
              .andThen((member) =>
                OrganizationService.findOrganizationOf(member)
              )
              .andThen((existing) =>
                existing
                  ? okAsync(existing)
                  : errAsync(
                      new AppError('INTERNAL_ERROR', 'Firm setup failed')
                    )
              )
      )
  },

  setupOrganization: (
    identity: Identity,
    member: Member | null,
    input: SetupOrganizationBody
  ) =>
    OrganizationService.findOrganizationOf(member).andThen((existing) =>
      existing
        ? okAsync(existing)
        : OrganizationService.createOrganization(identity, input)
    )
} as const

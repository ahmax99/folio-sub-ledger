import {
  type SetupOrganizationBody,
  AppError,
  MEMBER_MESSAGES
} from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'
import { v7 as uuidv7 } from 'uuid'

import type { AuthUser } from '@/modules/auth/auth.plugin.js'
import type { Member } from '@/modules/auth/permission.js'
import { organizationDb } from '@/modules/organizations/organization.db.js'
import { accessLogger } from '@/modules/users/accessLog.js'

type Identity = Pick<AuthUser, 'cognitoSub' | 'email' | 'name'>

const select = { id: true, name: true }
const memberFields = { id: true, orgId: true, role: true } as const

export const OrganizationService = {
  // The caller's row in orgId; without orgId, their only row (several need a choice).
  resolveMember: (
    cognitoSub: Identity['cognitoSub'],
    orgId: string | undefined
  ) =>
    organizationDb({ cognitoSub })
      .run((tx) =>
        tx.user.findMany({
          where: { cognitoSub, ...(orgId && { orgId }) },
          select: memberFields,
          take: 2
        })
      )
      .andThen(([first, second]) => {
        if (orgId && !first)
          return errAsync(
            new AppError('NOT_FOUND', MEMBER_MESSAGES.firmNotFound)
          )
        if (second)
          return errAsync(
            new AppError('BAD_REQUEST', MEMBER_MESSAGES.firmRequired)
          )

        return okAsync<Member | null, AppError>(first ?? null)
      }),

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

    return organizationDb({ orgId, cognitoSub })
      .run(async (tx) => {
        // Serialises one identity's setups, now that cognito_sub alone is not unique.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`setup:${cognitoSub}`}, 0))`
        const existing = await tx.user.findFirst({
          where: { cognitoSub },
          select: { id: true }
        })
        if (existing) return null

        const organization = await tx.organization.create({
          data: { id: orgId, name: organizationName },
          select
        })
        await tx.user.create({
          data: { id: memberId, cognitoSub, email, name, role: 'OWNER', orgId }
        })

        return organization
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
          : OrganizationService.resolveMember(cognitoSub, undefined)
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

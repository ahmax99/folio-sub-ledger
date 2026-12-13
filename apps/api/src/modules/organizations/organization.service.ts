import {
  type SetupOrganizationBody,
  AppError,
  MEMBER_MESSAGES
} from '@shared/config'
import { errAsync, okAsync, ResultAsync } from 'neverthrow'
import { v7 as uuidv7 } from 'uuid'

import { logger } from '@/config/logger.js'
import type { AuthUser } from '@/modules/auth/auth.plugin.js'
import type { Member } from '@/modules/auth/permission.js'
import { organizationDb } from '@/modules/organizations/organization.db.js'
import type { OrgContext } from '@/modules/organizations/organization.plugin.js'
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

  // The caller's own firms only; RLS on organizations is per firm, so one read per firm.
  listFirmsOf: (cognitoSub: Identity['cognitoSub']) =>
    organizationDb({ cognitoSub })
      .run((tx) =>
        tx.user.findMany({ where: { cognitoSub }, select: memberFields })
      )
      .andThen((members) =>
        ResultAsync.combine(
          members.map((member) =>
            OrganizationService.findOrganizationOf(member).map((firm) => ({
              id: member.orgId,
              name: firm?.name ?? '',
              role: member.role
            }))
          )
        )
      )
      .map((firms) => firms.sort((a, b) => a.name.localeCompare(b.name))),

  // The API cannot see a switch in stateless requests, so the web reports it here.
  recordSwitch: (
    fromOrgId: string | null,
    cognitoSub: Identity['cognitoSub'],
    { member }: OrgContext
  ) => {
    if (!member)
      return errAsync(new AppError('NOT_FOUND', MEMBER_MESSAGES.firmNotFound))
    const from = fromOrgId
      ? OrganizationService.resolveMember(cognitoSub, fromOrgId)
      : okAsync(null)

    return from.map(() => {
      logger.info({
        msg: 'Firm switched',
        actor: cognitoSub,
        memberId: member.id,
        fromOrgId,
        toOrgId: member.orgId,
        at: new Date().toISOString()
      })
    })
  },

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
          : OrganizationService.existingFirmOf(cognitoSub).andThen((existing) =>
              existing
                ? okAsync(existing)
                : errAsync(new AppError('INTERNAL_ERROR', 'Firm setup failed'))
            )
      )
  },

  // Setup needs no active firm: one firm is returned as is, and several have no single answer.
  existingFirmOf: (cognitoSub: Identity['cognitoSub']) =>
    organizationDb({ cognitoSub })
      .run((tx) =>
        tx.user.findMany({
          where: { cognitoSub },
          select: memberFields,
          take: 2
        })
      )
      .andThen(([first, second]) =>
        second
          ? errAsync(new AppError('CONFLICT', MEMBER_MESSAGES.alreadySetUp))
          : OrganizationService.findOrganizationOf(first ?? null)
      ),

  setupOrganization: (identity: Identity, input: SetupOrganizationBody) =>
    OrganizationService.existingFirmOf(identity.cognitoSub).andThen(
      (existing) =>
        existing
          ? okAsync(existing)
          : OrganizationService.createOrganization(identity, input)
    )
} as const

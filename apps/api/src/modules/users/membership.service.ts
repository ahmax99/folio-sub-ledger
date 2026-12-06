import { AdminDeleteUserCommand } from '@aws-sdk/client-cognito-identity-provider'
import { accessibleBy } from '@casl/prisma'
import {
  type ChangeRoleBody,
  MEMBER_MESSAGES,
  type MemberListItem,
  type Role,
  type UserIdParams
} from '@shared/config'
import type { Prisma } from '@shared/neon'
import { errAsync, okAsync } from 'neverthrow'

import { env } from '@/config/env.js'
import { logger } from '@/config/logger.js'
import { AppError } from '@/error/lib/AppError.js'
import { catchAsyncError } from '@/error/utils/catchError.js'
import type { AppAbility } from '@/lib/casl-prisma.js'
import { cognitoClient } from '@/lib/cognito.js'
import type { Member } from '@/modules/auth/permission.js'
import type { OrganizationDb } from '@/modules/organizations/organization.db.js'
import {
  type AccessChange,
  logAccessChange
} from '@/modules/users/accessLog.js'
import { memberSelect, UserService } from '@/modules/users/user.service.js'

type Log = (outcome: AccessChange['outcome'], oldRole?: Role | null) => void

// The BFF gives up after 10 s: answer before it, so a slow Cognito still ends as a logged partial removal.
const IDENTITY_DELETE_TIMEOUT_MS = 4000

// Lock before counting Owners, so two concurrent writes can't both see "another Owner remains".
const lockOrganization = (tx: Prisma.TransactionClient, orgId: string) =>
  tx.$executeRaw`SELECT 1 FROM organizations WHERE id = ${orgId}::uuid FOR UPDATE`

const countOwners = (tx: Prisma.TransactionClient, orgId: string) =>
  tx.user.count({ where: { orgId, role: 'OWNER' } })

// Expected refusals leave the transaction as values, so catchAsyncError doesn't report them to Sentry.
type Guarded<T> =
  | { status: 'ok'; oldRole: Role; value: T }
  | { status: 'last-owner'; oldRole: Role }
  | { status: 'not-found' }

const settle = <T>(outcome: Guarded<T>, log: Log) => {
  switch (outcome.status) {
    case 'ok':
      return okAsync<{ oldRole: Role; value: T }, AppError>(outcome)
    case 'last-owner':
      log('BAD_REQUEST', outcome.oldRole)

      return errAsync(new AppError('BAD_REQUEST', MEMBER_MESSAGES.lastOwner))
    case 'not-found':
      log('NOT_FOUND')

      return errAsync(new AppError('NOT_FOUND', 'User not found'))
  }
}

export const MembershipService = {
  changeRole: (
    id: UserIdParams['id'],
    { role }: ChangeRoleBody,
    actor: Member | null,
    db: OrganizationDb,
    ability: AppAbility
  ) => {
    const log: Log = (outcome, oldRole = null) =>
      logAccessChange({
        action: 'role_change',
        actorMemberId: actor?.id ?? null,
        targetMemberId: id,
        orgId: actor?.orgId ?? null,
        oldRole,
        newRole: role,
        outcome
      })

    return UserService.findUser(id, db, ability, 'manage')
      .andThen(({ orgId }) =>
        db.run(async (tx): Promise<Guarded<MemberListItem>> => {
          await lockOrganization(tx, orgId)
          const target = await tx.user.findFirst({
            where: { AND: [accessibleBy(ability).ofType('User'), { id }] },
            select: memberSelect
          })
          if (!target) return { status: 'not-found' }
          if (target.role === role)
            return { status: 'ok', oldRole: target.role, value: target }
          if (target.role === 'OWNER' && (await countOwners(tx, orgId)) <= 1)
            return { status: 'last-owner', oldRole: target.role }
          const value = await tx.user.update({
            where: { id },
            data: { role },
            select: memberSelect
          })

          return { status: 'ok', oldRole: target.role, value }
        })
      )
      .orTee((error) => log(error.code))
      .andThen((outcome) => settle(outcome, log))
      .map(({ oldRole, value }) => {
        log('SUCCESS', oldRole)

        return value
      })
  },

  // Also serves "Delete my account". The row goes first, so access ends even if the Cognito delete fails.
  remove: (
    id: UserIdParams['id'],
    actor: Member | null,
    db: OrganizationDb,
    ability: AppAbility
  ) => {
    const log: Log = (outcome, oldRole = null) =>
      logAccessChange({
        action: 'remove',
        actorMemberId: actor?.id ?? null,
        targetMemberId: id,
        orgId: actor?.orgId ?? null,
        oldRole,
        newRole: null,
        outcome
      })

    return UserService.findUser(id, db, ability, 'delete')
      .andThen(({ orgId }) =>
        db.run(
          async (
            tx
          ): Promise<Guarded<MemberListItem & { cognitoSub: string }>> => {
            await lockOrganization(tx, orgId)
            const target = await tx.user.findFirst({
              where: { AND: [accessibleBy(ability).ofType('User'), { id }] },
              select: { ...memberSelect, cognitoSub: true }
            })
            if (!target) return { status: 'not-found' }
            if (target.role === 'OWNER') {
              const members = await tx.user.count({ where: { orgId } })
              if (members === 1) {
                await tx.organization.delete({ where: { id: orgId } })

                return { status: 'ok', oldRole: target.role, value: target }
              }
              if ((await countOwners(tx, orgId)) <= 1)
                return { status: 'last-owner', oldRole: target.role }
            }
            await tx.user.delete({ where: { id } })

            return { status: 'ok', oldRole: target.role, value: target }
          }
        )
      )
      .orTee((error) => log(error.code))
      .andThen((outcome) => settle(outcome, log))
      .andThen(({ oldRole, value: { cognitoSub, ...member } }) => {
        const abortSignal = AbortSignal.timeout(IDENTITY_DELETE_TIMEOUT_MS)
        // The race also covers waits the signal can't reach, such as resolving AWS credentials.
        const deleted = Promise.race([
          cognitoClient.send(
            new AdminDeleteUserCommand({
              UserPoolId: env.COGNITO_USERPOOL_ID,
              Username: cognitoSub
            }),
            { abortSignal }
          ),
          new Promise<never>((_, reject) =>
            abortSignal.addEventListener(
              'abort',
              () => reject(abortSignal.reason),
              { once: true }
            )
          )
        ])

        return catchAsyncError(deleted)
          .map(() => {
            log('SUCCESS', oldRole)

            return member
          })
          .mapErr(() => {
            log('IDENTITY_DELETE_FAILED', oldRole)
            // The row is gone, so this line is the only record of which identity to clean up.
            logger.error({ msg: 'Identity delete failed', cognitoSub })

            return new AppError(
              'INTERNAL_ERROR',
              MEMBER_MESSAGES.partialRemoval
            )
          })
      })
  }
} as const

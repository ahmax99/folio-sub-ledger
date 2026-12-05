import { accessibleBy } from '@casl/prisma'
import type {
  AcceptedInvitation,
  CreateInvitationBody,
  CreatedInvitation,
  InvitableRole,
  InvitationIdParams,
  InvitationLanding,
  InvitationList
} from '@shared/config'
import type { Prisma, Role } from '@shared/neon'
import { errAsync, okAsync } from 'neverthrow'
import { v7 as uuidv7 } from 'uuid'

import { logger } from '@/config/logger.js'
import {
  INVITATION_HOURLY_LIMIT,
  INVITATION_PENDING_LIMIT,
  INVITATION_TTL_MS
} from '@/constants/index.js'
import { AppError } from '@/error/lib/AppError.js'
import { authorizeResource } from '@/lib/authorizeResource.js'
import { type AppAbility, subject } from '@/lib/casl-prisma.js'
import type { AuthUser } from '@/modules/auth/auth.plugin.js'
import type { Member } from '@/modules/auth/permission.js'
import {
  invitationTokenDb,
  purgeExpiredEmails
} from '@/modules/invitations/invitation.db.js'
import {
  createInvitationToken,
  INVITATION_NOT_FOUND,
  parseInvitationToken
} from '@/modules/invitations/invitation.token.js'
import type { OrganizationDb } from '@/modules/organizations/organization.db.js'

const listSelect = {
  id: true,
  email: true,
  role: true,
  createdAt: true,
  expiresAt: true
} as const

type InvitationRow = {
  id: string
  email: string | null
  role: Role
  createdAt: Date
  expiresAt: Date
}

// The invitations_role_invitable CHECK constraint keeps OWNER out of the table.
const invitableRole = (role: Role) => role as InvitableRole

const toListItem = ({ id, email, role, createdAt, expiresAt }: InvitationRow) =>
  ({
    id,
    email: email ?? '',
    role: invitableRole(role),
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString()
  }) satisfies CreatedInvitation['invitation']

const requireOwner = (
  member: Member | null,
  ability: AppAbility,
  action: 'create' | 'read' | 'delete',
  forbidden: string
) =>
  member && ability.can(action, 'Invitation')
    ? okAsync<Member, AppError>(member)
    : errAsync<Member, AppError>(new AppError('FORBIDDEN', forbidden))

// Never the invitee email or the token: logs are kept longer than invitations.
const logEvent = (
  msg: string,
  member: Member,
  invitation: { id: string; role: string }
) =>
  logger.info({
    msg,
    actor: member.id,
    orgId: member.orgId,
    invitationId: invitation.id,
    role: invitation.role,
    at: new Date().toISOString(),
    outcome: 'ok'
  })

type RefusalReason =
  | 'not_found'
  | 'used'
  | 'revoked'
  | 'expired'
  | 'unverified'
  | 'email_mismatch'
  | 'already_member'
  | 'lost_race'

const REFUSALS = {
  not_found: ['NOT_FOUND', INVITATION_NOT_FOUND],
  used: ['NOT_FOUND', INVITATION_NOT_FOUND],
  revoked: ['NOT_FOUND', INVITATION_NOT_FOUND],
  expired: ['NOT_FOUND', INVITATION_NOT_FOUND],
  unverified: [
    'FORBIDDEN',
    'Verify your email address before accepting this invitation'
  ],
  email_mismatch: [
    'FORBIDDEN',
    'This invitation was sent to a different email address. Sign in with that address.'
  ],
  already_member: ['CONFLICT', 'You are already a member of this firm'],
  lost_race: ['NOT_FOUND', INVITATION_NOT_FOUND]
} as const satisfies Record<RefusalReason, readonly [AppError['code'], string]>

// Every invalid-token outcome maps to one reason; unknown, used, revoked and expired look the same to the caller.
const findUsable = (token: string) =>
  parseInvitationToken(token).asyncAndThen(({ orgId, tokenHash }) =>
    invitationTokenDb(orgId)
      .findByTokenHash(tokenHash)
      .map((invitation) => {
        const reason: RefusalReason | null = !invitation
          ? 'not_found'
          : invitation.status === 'ACCEPTED'
            ? 'used'
            : invitation.status !== 'PENDING'
              ? 'revoked'
              : invitation.expiresAt <= new Date()
                ? 'expired'
                : null
        return { orgId, tokenHash, invitation, reason }
      })
  )

const refuse = (
  reason: RefusalReason,
  actor: string,
  invitation?: { id: string; orgId: string } | null
) => {
  logger.info({
    msg: 'Invitation refused',
    reason,
    ...(invitation && { orgId: invitation.orgId, invitationId: invitation.id }),
    actor,
    at: new Date().toISOString()
  })
  const [code, message] = REFUSALS[reason]
  return errAsync<never, AppError>(new AppError(code, message))
}

// A pending invitation to the same email gets replaced, so it doesn't count against the limit.
const overLimits = async (
  tx: Prisma.TransactionClient,
  ability: AppAbility,
  email: string
) => {
  const now = Date.now()
  const scope = accessibleBy(ability, 'read').ofType('Invitation')
  const sentLastHour = await tx.invitation.count({
    where: { AND: [scope, { createdAt: { gt: new Date(now - 60 * 60_000) } }] }
  })
  const pending = await tx.invitation.count({
    where: {
      AND: [
        scope,
        { status: 'PENDING', expiresAt: { gt: new Date(now) } },
        { NOT: { email } }
      ]
    }
  })
  return (
    sentLastHour >= INVITATION_HOURLY_LIMIT ||
    pending >= INVITATION_PENDING_LIMIT
  )
}

// RLS hides other firms, so their members fall through like unknown emails.
const isMember = async (
  tx: Prisma.TransactionClient,
  ability: AppAbility,
  email: string
) =>
  (await tx.user.findFirst({
    where: {
      AND: [
        accessibleBy(ability).ofType('User'),
        { email: { equals: email, mode: 'insensitive' } }
      ]
    },
    select: { id: true }
  })) !== null

const replacePending = async (
  tx: Prisma.TransactionClient,
  ability: AppAbility,
  owner: Member,
  email: string
) => {
  const replaced = await tx.invitation.findFirst({
    where: {
      AND: [
        accessibleBy(ability, 'update').ofType('Invitation'),
        { status: 'PENDING', email }
      ]
    },
    select: { id: true, role: true }
  })
  if (replaced)
    await tx.invitation.update({
      where: { id: replaced.id },
      data: {
        status: 'REPLACED',
        revokedAt: new Date(),
        revokedByMemberId: owner.id,
        email: null
      }
    })
  return replaced
}

const insertInvitation = async (
  tx: Prisma.TransactionClient,
  owner: Member,
  input: CreateInvitationBody
) => {
  const { token, tokenHash } = createInvitationToken(owner.orgId)
  const invitation = await tx.invitation.create({
    data: {
      orgId: owner.orgId,
      email: input.email,
      role: input.role,
      tokenHash,
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      invitedByMemberId: owner.id
    },
    select: listSelect
  })
  const { name } = await tx.organization.findUniqueOrThrow({
    where: { id: owner.orgId },
    select: { name: true }
  })
  return {
    invitation: toListItem(invitation),
    token,
    organizationName: name
  } satisfies CreatedInvitation
}

export const InvitationService = {
  create: (
    input: CreateInvitationBody,
    member: Member | null,
    db: OrganizationDb,
    ability: AppAbility
  ) =>
    requireOwner(member, ability, 'create', 'Cannot invite members').andThen(
      (owner) =>
        db
          .run(async (tx) => {
            await purgeExpiredEmails(tx)
            // Serialises one firm's creates, so two requests can't both pass the limits.
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${owner.orgId}, 0))`
            if (await overLimits(tx, ability, input.email))
              return { outcome: 'rate_limited' as const }
            if (await isMember(tx, ability, input.email))
              return { outcome: 'member' as const }
            const replaced = await replacePending(
              tx,
              ability,
              owner,
              input.email
            )
            return {
              outcome: 'created' as const,
              replaced,
              created: await insertInvitation(tx, owner, input)
            }
          })
          .andThen((result) => {
            switch (result.outcome) {
              case 'rate_limited':
                return errAsync(
                  new AppError(
                    'RATE_LIMIT_EXCEEDED',
                    'Your firm has sent too many invitations. Try again later.'
                  )
                )
              case 'member':
                return errAsync(
                  new AppError(
                    'CONFLICT',
                    'This person is already a member of your firm'
                  )
                )
              default:
                if (result.replaced)
                  logEvent('Invitation replaced', owner, result.replaced)
                logEvent('Invitation created', owner, result.created.invitation)
                return okAsync<CreatedInvitation, AppError>(result.created)
            }
          })
    ),

  listPending: (
    member: Member | null,
    db: OrganizationDb,
    ability: AppAbility
  ) =>
    requireOwner(member, ability, 'read', 'Cannot list invitations').andThen(
      () =>
        db
          .run(async (tx) => {
            await purgeExpiredEmails(tx)
            return tx.invitation.findMany({
              where: {
                AND: [
                  accessibleBy(ability, 'read').ofType('Invitation'),
                  { status: 'PENDING', expiresAt: { gt: new Date() } }
                ]
              },
              select: listSelect,
              orderBy: { createdAt: 'desc' },
              // create() never lets a firm exceed this many pending invitations.
              take: INVITATION_PENDING_LIMIT
            })
          })
          .map((rows): InvitationList => rows.map(toListItem))
    ),

  revoke: (
    id: InvitationIdParams['id'],
    member: Member | null,
    db: OrganizationDb,
    ability: AppAbility
  ) =>
    requireOwner(member, ability, 'delete', 'Cannot revoke invitations')
      .andThen((owner) =>
        authorizeResource(
          db.run(async (tx) => {
            await purgeExpiredEmails(tx)
            return tx.invitation.findFirst({
              where: {
                AND: [
                  accessibleBy(ability, 'delete').ofType('Invitation'),
                  { id, status: 'PENDING' }
                ]
              }
            })
          }),
          {
            notFound: 'Invitation not found',
            forbidden: 'Cannot revoke this invitation',
            can: (invitation) =>
              ability.can('delete', subject('Invitation', invitation))
          }
        ).map((invitation) => ({ owner, invitation }))
      )
      .andThen(({ owner, invitation }) =>
        db
          .run((tx) =>
            tx.invitation.updateMany({
              where: { id: invitation.id, status: 'PENDING' },
              data: {
                status: 'REVOKED',
                revokedAt: new Date(),
                revokedByMemberId: owner.id,
                email: null
              }
            })
          )
          .andThen(({ count }) => {
            // An accept or another revoke won the race after the read.
            if (count === 0)
              return errAsync(new AppError('NOT_FOUND', 'Invitation not found'))
            logEvent('Invitation revoked', owner, invitation)
            return okAsync<void, AppError>(undefined)
          })
      ),

  lookup: (token: string) =>
    findUsable(token).andThen(({ invitation, reason }) =>
      invitation && !reason
        ? okAsync<InvitationLanding, AppError>({
            organizationName: invitation.organization.name,
            role: invitableRole(invitation.role),
            expiresAt: invitation.expiresAt.toISOString()
          })
        : errAsync(new AppError('NOT_FOUND', INVITATION_NOT_FOUND))
    ),

  accept: (token: string, user: AuthUser) =>
    findUsable(token)
      .orElse((error) =>
        error.code === 'NOT_FOUND'
          ? refuse('not_found', user.cognitoSub)
          : errAsync(error)
      )
      .andThen(({ orgId, tokenHash, invitation, reason }) => {
        if (!invitation || reason)
          return refuse(reason ?? 'not_found', user.cognitoSub, invitation)
        if (!user.emailVerified)
          return refuse('unverified', user.cognitoSub, invitation)
        const email = user.email.trim().toLowerCase()
        if (email !== invitation.email)
          return refuse('email_mismatch', user.cognitoSub, invitation)

        const role = invitableRole(invitation.role)
        return invitationTokenDb(orgId)
          .accept({
            invitationId: invitation.id,
            tokenHash,
            newUser: {
              id: uuidv7(),
              cognitoSub: user.cognitoSub,
              email,
              name: user.name,
              role
            }
          })
          .andThen((outcome) => {
            if (outcome !== 'accepted')
              return refuse(outcome, user.cognitoSub, invitation)
            logger.info({
              msg: 'Access provisioned',
              actor: user.cognitoSub,
              orgId,
              role,
              invitationId: invitation.id,
              invitedBy: invitation.invitedByMemberId,
              at: new Date().toISOString()
            })
            return okAsync<AcceptedInvitation, AppError>({ orgId, role })
          })
      })
} as const

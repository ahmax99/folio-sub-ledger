import { accessibleBy } from '@casl/prisma'
import type { UpdateUserBody, UserIdParams } from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'

import { MEMBER_LIST_LIMIT } from '@/constants/index.js'
import { AppError } from '@/error/lib/AppError.js'
import { authorizeResource } from '@/lib/authorizeResource.js'
import { type AppAbility, subject } from '@/lib/casl-prisma.js'
import type { AuthUser } from '@/modules/auth/auth.plugin.js'
import type { OrganizationDb } from '@/modules/organizations/organization.db.js'

export const memberSelect = {
  id: true,
  name: true,
  email: true,
  role: true
} as const

export const UserService = {
  findUser: (
    id: UserIdParams['id'],
    db: OrganizationDb,
    ability: AppAbility,
    action: 'read' | 'update' | 'delete' | 'manage'
  ) =>
    authorizeResource(
      db.run((tx) =>
        tx.user.findFirst({
          where: { AND: [accessibleBy(ability).ofType('User'), { id }] }
        })
      ),
      {
        notFound: 'User not found',
        forbidden: `Cannot ${action} this user`,
        can: (user) => ability.can(action, subject('User', user))
      }
    ),

  listMembers: (db: OrganizationDb, ability: AppAbility) =>
    authorizeResource(ability, {
      forbidden: 'Cannot list users',
      can: (granted) => granted.can('read', 'User')
    })
      .andThen(() =>
        db.run((tx) =>
          tx.user.findMany({
            where: accessibleBy(ability).ofType('User'),
            select: memberSelect,
            orderBy: [{ name: 'asc' }, { email: 'asc' }],
            // One past the limit tells "at the limit" from "over it" without a count query.
            take: MEMBER_LIST_LIMIT + 1
          })
        )
      )
      .andThen((members) =>
        members.length > MEMBER_LIST_LIMIT
          ? errAsync(
              new AppError(
                'INTERNAL_ERROR',
                'This firm has more members than the list can show'
              )
            )
          : okAsync(members)
      ),

  getById: (id: UserIdParams['id'], db: OrganizationDb, ability: AppAbility) =>
    UserService.findUser(id, db, ability, 'read').map(
      ({ id, name, email, role }) => ({ id, name, email, role })
    ),

  getMe: (cognitoSub: AuthUser['cognitoSub'], db: OrganizationDb) =>
    authorizeResource(
      db.run((tx) =>
        tx.user.findUnique({
          where: { cognitoSub },
          include: { organization: { select: { id: true, name: true } } }
        })
      ),
      { notFound: 'User not found' }
    ),

  update: (
    id: UserIdParams['id'],
    input: UpdateUserBody,
    db: OrganizationDb,
    ability: AppAbility
  ) =>
    UserService.findUser(id, db, ability, 'update').andThen(() =>
      db.run((tx) =>
        tx.user.update({ where: { id }, data: input, select: memberSelect })
      )
    )
} as const

import { accessibleBy } from '@casl/prisma'
import {
  type UpdateUserBody,
  type UserIdParams,
  AppError
} from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'

import { MEMBER_LIST_LIMIT } from '@/constants/index.js'
import { type AppAbility, subject } from '@/lib/casl-prisma.js'
import { requireFound, requirePermission } from '@/lib/guards.js'
import type { AuthUser } from '@/modules/auth/auth.plugin.js'
import type { OrganizationDb } from '@/modules/organizations/organization.db.js'

export const memberSelect = {
  id: true,
  name: true,
  email: true,
  role: true
} as const

// JSON has no Date: send the ISO strings UserModel.user describes.
const toUserResponse = <T extends { createdAt: Date; updatedAt: Date }>({
  createdAt,
  updatedAt,
  ...user
}: T) => ({
  ...user,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString()
})

export const UserService = {
  findUser: (
    id: UserIdParams['id'],
    db: OrganizationDb,
    ability: AppAbility,
    action: 'read' | 'update' | 'delete' | 'manage'
  ) =>
    requireFound(
      db.run((tx) =>
        tx.user.findFirst({
          where: { AND: [accessibleBy(ability).ofType('User'), { id }] }
        })
      ),
      'User not found'
    ).andThen((user) =>
      requirePermission(
        ability.can(action, subject('User', user)),
        `Cannot ${action} this user`
      ).map(() => user)
    ),

  listMembers: (db: OrganizationDb, ability: AppAbility) =>
    requirePermission(ability.can('read', 'User'), 'Cannot list users')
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
    requireFound(
      db.run((tx) =>
        tx.user.findUnique({
          where: { cognitoSub },
          include: { organization: { select: { id: true, name: true } } }
        })
      ),
      'User not found'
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
    ),

  // The caller's own record in its /users/me wire shape.
  getProfile: (cognitoSub: AuthUser['cognitoSub'], db: OrganizationDb) =>
    UserService.getMe(cognitoSub, db).map(toUserResponse)
} as const

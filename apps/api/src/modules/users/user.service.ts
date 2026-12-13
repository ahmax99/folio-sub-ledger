import { accessibleBy } from '@casl/prisma'
import {
  type UpdateUserBody,
  type UploadImageQuery,
  type UserIdParams,
  AppError
} from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'

import { MEMBER_LIST_LIMIT } from '@/constants/index.js'
import { subject } from '@/lib/casl-prisma.js'
import { requireFound, requirePermission } from '@/lib/guards.js'
import type { AuthUser } from '@/modules/auth/auth.plugin.js'
import type { OrganizationDb } from '@/modules/organizations/organization.db.js'
import type { OrgContext } from '@/modules/organizations/organization.plugin.js'
import { UploadService } from '@/modules/upload/upload.service.js'

export const memberSelect = {
  id: true,
  name: true,
  email: true,
  role: true
} as const

export const UserService = {
  findUser: (
    id: UserIdParams['id'],
    action: 'read' | 'update' | 'delete' | 'manage',
    { db, ability }: OrgContext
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

  listMembers: ({ db, ability }: OrgContext) =>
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

  getById: (id: UserIdParams['id'], ctx: OrgContext) =>
    UserService.findUser(id, 'read', ctx).map(({ id, name, email, role }) => ({
      id,
      name,
      email,
      role
    })),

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

  // Before firm setup the caller has no member row to act on.
  selfId: ({ member }: OrgContext) =>
    requireFound(
      okAsync<string | null, AppError>(member?.id ?? null),
      'User not found'
    ),

  update: (id: UserIdParams['id'], input: UpdateUserBody, ctx: OrgContext) =>
    UserService.findUser(id, 'update', ctx).andThen(() =>
      ctx.db.run((tx) =>
        tx.user.update({ where: { id }, data: input, select: memberSelect })
      )
    ),

  updateSelf: (input: UpdateUserBody, ctx: OrgContext) =>
    UserService.selfId(ctx).andThen((id) => UserService.update(id, input, ctx)),

  // JSON has no Date: send the ISO strings UserModel.user describes.
  getProfile: (cognitoSub: AuthUser['cognitoSub'], db: OrganizationDb) =>
    UserService.getMe(cognitoSub, db).map(
      ({ createdAt, updatedAt, ...user }) => ({
        ...user,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString()
      })
    ),

  getAvatarUploadUrl: (
    cognitoSub: AuthUser['cognitoSub'],
    { filename, contentType }: UploadImageQuery,
    { db, ability }: OrgContext
  ) =>
    UserService.getMe(cognitoSub, db)
      .andThen((self) =>
        requirePermission(
          ability.can('update', subject('User', self)),
          'Cannot upload files'
        )
      )
      .andThen(() =>
        UploadService.getPresignedUrl('account', filename, contentType)
      )
} as const

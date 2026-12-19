import type { Ability } from '@casl/ability'
import type { PrismaQueryOf, Subjects } from '@casl/prisma'
import type { PermissionAction } from '@shared/config'
import type { Prisma } from '@shared/neon'

export { subject } from '@casl/ability'
export { createPrismaAbility } from '@casl/prisma'

type AppSubjects =
  | 'all'
  | Subjects<{
      Organization: Prisma.OrganizationGetPayload<object>
      User: Prisma.UserGetPayload<object>
      Invitation: Prisma.InvitationGetPayload<object>
      Portfolio: Prisma.PortfolioGetPayload<object>
    }>

export type AppAbility = Ability<
  [PermissionAction, AppSubjects],
  PrismaQueryOf<Prisma.TypeMap>
>

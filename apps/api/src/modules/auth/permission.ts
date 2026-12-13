import { memberRules } from '@shared/config'
import type { User } from '@shared/neon'

import { type AppAbility, createPrismaAbility } from '@/lib/casl-prisma.js'

export type Member = Pick<User, 'id' | 'orgId' | 'role'>

export const getUserPermissions = (member?: Member | null) =>
  createPrismaAbility<AppAbility>(memberRules(member))

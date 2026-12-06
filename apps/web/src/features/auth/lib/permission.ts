import { createMongoAbility } from '@casl/ability'
import { memberRules, type User } from '@shared/config'

import type { AppAbility } from '@/lib/casl'

export const getUserPermissions = (
  user?: Pick<User, 'id' | 'orgId' | 'role'>
) => createMongoAbility<AppAbility>(memberRules(user))

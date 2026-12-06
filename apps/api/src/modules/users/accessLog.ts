import type { ErrorCode, Role } from '@shared/config'

import { logger } from '@/config/logger.js'

// No email or name field: the access-change record carries ids and roles only.
export interface AccessChange {
  action: 'role_change' | 'remove'
  actorMemberId: string | null
  targetMemberId: string
  orgId: string | null
  oldRole: Role | null
  newRole: Role | null
  outcome: 'SUCCESS' | 'IDENTITY_DELETE_FAILED' | ErrorCode
}

export const logAccessChange = (entry: AccessChange) =>
  logger.info({
    msg: 'Member access changed',
    ...entry,
    at: new Date().toISOString()
  })

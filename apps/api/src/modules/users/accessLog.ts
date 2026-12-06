import type { ErrorCode, Role } from '@shared/config'

import { logger } from '@/config/logger.js'
import type { Member } from '@/modules/auth/permission.js'

// No email or name field: the access-change record carries ids and roles only.
export interface AccessChange {
  action: 'role_change' | 'remove' | 'provision'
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

// Binds who did what to whom once; each call adds only the outcome and the old role.
export const accessLogger =
  (
    action: AccessChange['action'],
    targetMemberId: AccessChange['targetMemberId'],
    actor: Member | null,
    newRole: AccessChange['newRole']
  ) =>
  (outcome: AccessChange['outcome'], oldRole: Role | null = null) =>
    logAccessChange({
      action,
      actorMemberId: actor?.id ?? null,
      targetMemberId,
      orgId: actor?.orgId ?? null,
      oldRole,
      newRole,
      outcome
    })

export type AccessLog = ReturnType<typeof accessLogger>

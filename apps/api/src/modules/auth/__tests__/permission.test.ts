import { createMongoAbility } from '@casl/ability'
import { memberRules } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import { subject } from '@/lib/casl-prisma.js'
import { getUserPermissions } from '@/modules/auth/permission.js'

const self = { id: 'u1', orgId: 'o1' }

describe('getUserPermissions', () => {
  it('lets an owner do everything an analyst of the same firm can', () => {
    // The API's own rules, checked against partial subjects (AppAbility types them as full Prisma rows).
    const ability = createMongoAbility(
      getUserPermissions({ ...self, role: 'OWNER' }).rules
    )

    for (const rule of memberRules({ ...self, role: 'ANALYST' }))
      for (const action of [rule.action].flat())
        expect(
          ability.can(
            action,
            subject(rule.subject, { orgId: self.orgId, ...rule.conditions })
          )
        ).toBe(true)
  })

  it('gives a reviewer no Portfolio ability', () => {
    const ability = getUserPermissions({ ...self, role: 'REVIEWER' })

    for (const action of ['create', 'read', 'update', 'delete'] as const)
      expect(ability.can(action, 'Portfolio')).toBe(false)
  })
})

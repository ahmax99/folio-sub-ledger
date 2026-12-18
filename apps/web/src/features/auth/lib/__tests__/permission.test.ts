import { subject } from '@casl/ability'
import { memberRules } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import { getUserPermissions } from '../permission'

const self = { id: 'u1', orgId: 'o1' }
const colleague = { id: 'u2', orgId: 'o1' }
const stranger = { id: 'u3', orgId: 'o2' }

describe('getUserPermissions', () => {
  it('grants nothing without a user', () => {
    expect(getUserPermissions().rules).toEqual([])
  })

  it('lets an analyst read their firm and edit only themselves', () => {
    const ability = getUserPermissions({ ...self, role: 'ANALYST' })

    expect(ability.can('read', subject('User', colleague))).toBe(true)
    expect(ability.can('read', subject('User', stranger))).toBe(false)
    expect(ability.can('update', subject('User', self))).toBe(true)
    expect(ability.can('update', subject('User', colleague))).toBe(false)
  })

  it('lets an owner manage everyone in their firm only', () => {
    const ability = getUserPermissions({ ...self, role: 'OWNER' })

    expect(ability.can('delete', subject('User', colleague))).toBe(true)
    expect(ability.can('delete', subject('User', stranger))).toBe(false)
  })

  it("lets a member read their own firm's Organization", () => {
    const ability = getUserPermissions({ ...self, role: 'ANALYST' })

    expect(ability.can('read', 'Organization')).toBe(true)
    expect(ability.can('read', subject('Organization', { id: 'o1' }))).toBe(
      true
    )
  })

  it("does not let a member read or update another firm's Organization", () => {
    const ability = getUserPermissions({ ...self, role: 'ANALYST' })

    expect(ability.can('read', subject('Organization', { id: 'o2' }))).toBe(
      false
    )
    expect(ability.can('update', subject('Organization', { id: 'o1' }))).toBe(
      false
    )
  })

  it("lets an owner update their own firm's Organization only", () => {
    const ability = getUserPermissions({ ...self, role: 'OWNER' })

    expect(ability.can('update', subject('Organization', { id: 'o1' }))).toBe(
      true
    )
    expect(ability.can('update', subject('Organization', { id: 'o2' }))).toBe(
      false
    )
  })

  it('lets an owner do everything an analyst of the same firm can', () => {
    const ability = getUserPermissions({ ...self, role: 'OWNER' })

    for (const rule of memberRules({ ...self, role: 'ANALYST' }))
      for (const action of [rule.action].flat())
        expect(
          ability.can(
            action,
            subject(rule.subject, {
              id: self.id,
              orgId: self.orgId,
              ...rule.conditions
            })
          )
        ).toBe(true)
  })

  it('gives a reviewer no Portfolio ability', () => {
    const ability = getUserPermissions({ ...self, role: 'REVIEWER' })

    for (const action of ['create', 'read', 'update', 'delete'] as const)
      expect(ability.can(action, 'Portfolio')).toBe(false)
  })
})

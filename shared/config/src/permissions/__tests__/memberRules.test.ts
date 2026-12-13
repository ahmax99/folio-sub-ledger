import { createMongoAbility, subject } from '@casl/ability'
import { describe, expect, it } from 'vite-plus/test'

import { memberRules } from '../memberRules.js'

const owner = { id: 'u1', orgId: 'o1', role: 'OWNER' } as const
const analyst = { id: 'u1', orgId: 'o1', role: 'ANALYST' } as const
const colleague = { id: 'u2', orgId: 'o1' }
const stranger = { id: 'u3', orgId: 'o2' }

const abilityOf = (member: Parameters<typeof memberRules>[0]) =>
  createMongoAbility(memberRules(member))

describe('memberRules', () => {
  it('returns no rules without a member', () => {
    expect(memberRules()).toEqual([])
    expect(memberRules(null)).toEqual([])
  })

  it("an Owner can update their Organization but not another firm's", () => {
    const ability = abilityOf(owner)

    expect(ability.can('update', subject('Organization', { id: 'o1' }))).toBe(
      true
    )
    expect(ability.can('update', subject('Organization', { id: 'o2' }))).toBe(
      false
    )
  })

  it('an Owner can manage every User in their firm and none outside it', () => {
    const ability = abilityOf(owner)

    expect(ability.can('delete', subject('User', colleague))).toBe(true)
    expect(ability.can('delete', subject('User', stranger))).toBe(false)
  })

  it('an Owner can manage Invitations in their firm', () => {
    const ability = abilityOf(owner)

    expect(ability.can('create', subject('Invitation', { orgId: 'o1' }))).toBe(
      true
    )
    expect(ability.can('create', subject('Invitation', { orgId: 'o2' }))).toBe(
      false
    )
  })

  it('a Member (ANALYST) can read their Organization but not update it', () => {
    const ability = abilityOf(analyst)

    expect(ability.can('read', subject('Organization', { id: 'o1' }))).toBe(
      true
    )
    expect(ability.can('update', subject('Organization', { id: 'o1' }))).toBe(
      false
    )
  })

  it("a Member can read Users in their firm but not another firm's", () => {
    const ability = abilityOf(analyst)

    expect(ability.can('read', subject('User', colleague))).toBe(true)
    expect(ability.can('read', subject('User', stranger))).toBe(false)
  })

  it('a Member can update and delete only their own User', () => {
    const ability = abilityOf(analyst)
    const self = { id: 'u1', orgId: 'o1' }

    expect(ability.can('update', subject('User', self))).toBe(true)
    expect(ability.can('delete', subject('User', self))).toBe(true)
    expect(ability.can('update', subject('User', colleague))).toBe(false)
    expect(ability.can('delete', subject('User', colleague))).toBe(false)
  })

  it('a REVIEWER gets the same rules as an ANALYST', () => {
    expect(memberRules({ ...analyst, role: 'REVIEWER' })).toEqual(
      memberRules(analyst)
    )
  })
})

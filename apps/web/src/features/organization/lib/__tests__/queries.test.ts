import { describe, expect, it, vi } from 'vite-plus/test'

import { invitationsQueryOptions } from '@/features/invitations/lib/queries'

import { currentMemberQueryOptions, membersQueryOptions } from '../queries'

vi.mock('../../organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))
vi.mock('@/features/invitations/invitations.functions', () => ({
  fetchInvitations: vi.fn(),
  fetchInvitationLanding: vi.fn()
}))

const ORG_A = '0193a000-0000-7000-8000-0000000000aa'
const ORG_B = '0193a000-0000-7000-8000-0000000000bb'

describe('organization query keys', () => {
  it.each([
    ['members', membersQueryOptions],
    ['current member', currentMemberQueryOptions],
    ['invitations', invitationsQueryOptions]
  ])('every %s key includes the orgId', (_name, options) => {
    expect(options(ORG_A).queryKey).toContain(ORG_A)
    expect(options(ORG_A).queryKey).not.toEqual(options(ORG_B).queryKey)
  })
})

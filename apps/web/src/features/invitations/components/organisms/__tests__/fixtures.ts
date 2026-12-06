import type { InvitationListItem, User } from '@shared/config'

export const invitation = (
  index: number,
  overrides: Partial<InvitationListItem> = {}
): InvitationListItem => ({
  id: `0193a000-0000-7000-8000-00000000010${index}`,
  email: `invitee${index}@acme.test`,
  role: 'ANALYST',
  createdAt: '2026-12-05T09:00:00.000Z',
  expiresAt: '2026-12-12T09:00:00.000Z',
  ...overrides
})

export const memberOf = (role: User['role']) => ({
  id: '0193a000-0000-7000-8000-000000000001',
  orgId: '0193a000-0000-7000-8000-000000000009',
  role
})

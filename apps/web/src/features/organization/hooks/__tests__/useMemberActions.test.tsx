import { AppError } from '@shared/config'
import { act, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vite-plus/test'

import { leaveAndSignOut } from '@/features/auth/lib/leaveAndSignOut'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { renderWithProviders } from '@/test/render'

import { membersQueryOptions } from '../../lib/queries'
import { changeMemberRole, removeMember } from '../../organization.functions'
import { useMemberActions } from '../useMemberActions'

vi.mock('../../organization.functions', () => ({
  changeMemberRole: vi.fn(),
  removeMember: vi.fn(),
  fetchMembers: vi.fn()
}))
vi.mock('@/features/auth/auth.functions', () => ({
  fetchSessionState: vi.fn()
}))
vi.mock('@/features/auth/lib/leaveAndSignOut', () => ({
  leaveAndSignOut: vi.fn((leave: () => Promise<unknown>) => leave())
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))

const ORG = '0193a000-0000-7000-8000-0000000000ff'
const SELF = '0193a000-0000-7000-8000-000000000001'
const OTHER = '0193a000-0000-7000-8000-000000000002'
const other = { id: OTHER, name: 'Sam Lee', email: 'sam@acme.test' }

const setup = async () => {
  let actions: ReturnType<typeof useMemberActions> | undefined
  const Harness = () => {
    actions = useMemberActions({ orgId: ORG, currentUserId: SELF })

    return null
  }
  const rendered = await renderWithProviders(<Harness />)
  const invalidate = vi.spyOn(rendered.queryClient, 'invalidateQueries')
  const run = <T,>(fn: (a: ReturnType<typeof useMemberActions>) => T) =>
    act(async () => {
      await Promise.resolve(fn(actions!)).catch(() => undefined)
    })

  return { ...rendered, invalidate, run }
}

const invalidatedKeys = (invalidate: { mock: { calls: unknown[][] } }) =>
  invalidate.mock.calls.map(
    ([filters]) => (filters as { queryKey: unknown }).queryKey
  )

describe('useMemberActions', () => {
  it('changeRole on another member refreshes the members list only', async () => {
    vi.mocked(changeMemberRole).mockResolvedValue({
      ...other,
      role: 'REVIEWER'
    })
    const { invalidate, run, router } = await setup()

    await run((a) => a.changeRole.mutateAsync({ id: OTHER, role: 'REVIEWER' }))

    expect(changeMemberRole).toHaveBeenCalledWith({
      data: { orgId: ORG, id: OTHER, role: 'REVIEWER' }
    })
    expect(invalidatedKeys(invalidate)).toEqual([
      membersQueryOptions(ORG).queryKey
    ])
    expect(router.state.location.pathname).toBe('/')
    expect(toast.success).toHaveBeenCalled()
  })

  it('changeRole on the caller re-reads the session and reloads the members route', async () => {
    vi.mocked(changeMemberRole).mockResolvedValue({
      ...other,
      id: SELF,
      role: 'ANALYST'
    })
    const { invalidate, run, router } = await setup()

    await run((a) => a.changeRole.mutateAsync({ id: SELF, role: 'ANALYST' }))

    expect(invalidatedKeys(invalidate)).toEqual(
      expect.arrayContaining([
        membersQueryOptions(ORG).queryKey,
        sessionQueryOptions.queryKey
      ])
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/firms/${ORG}/members`)
    )
  })

  it('removeMember on the caller signs them out', async () => {
    vi.mocked(removeMember).mockResolvedValue({ ...other, role: 'OWNER' })
    const { run } = await setup()

    await run((a) => a.removeMember.mutateAsync({ id: SELF }))

    expect(removeMember).toHaveBeenCalledWith({
      data: { orgId: ORG, id: SELF }
    })
    expect(leaveAndSignOut).toHaveBeenCalledOnce()
  })

  it('a failed removeMember refreshes the members list, shows no success toast and keeps the error inline', async () => {
    vi.mocked(removeMember).mockRejectedValue(
      new AppError('INTERNAL_ERROR', 'partial')
    )
    const { invalidate, run, queryClient } = await setup()

    await run((a) => a.removeMember.mutateAsync({ id: OTHER }))

    const [mutation] = queryClient.getMutationCache().getAll()
    expect(mutation?.meta).toEqual({ inlineError: true })
    expect(invalidatedKeys(invalidate)).toEqual([
      membersQueryOptions(ORG).queryKey
    ])
    expect(toast.success).not.toHaveBeenCalled()
    expect(leaveAndSignOut).not.toHaveBeenCalled()
  })
})

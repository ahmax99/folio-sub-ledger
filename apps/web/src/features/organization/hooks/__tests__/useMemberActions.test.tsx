import { AppError } from '@shared/config'
import { act, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vite-plus/test'

import { deleteUser } from '@/features/account/account.functions'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { SERVER_ROUTES } from '@/lib/routes'
import { recordDocumentLoads, renderWithProviders } from '@/test/render'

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
vi.mock(
  '@/features/account/account.functions',
  () => import('@/test/mocks/accountFunctions')
)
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
  const documentLoads = recordDocumentLoads(rendered.router)
  const run = <T,>(fn: (a: ReturnType<typeof useMemberActions>) => T) =>
    act(async () => {
      await Promise.resolve(fn(actions!)).catch(() => undefined)
    })

  return { ...rendered, invalidate, run, documentLoads }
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

  it('removeMember on the caller leaves through DELETE /users/me and signs out with the last firm', async () => {
    vi.mocked(deleteUser).mockResolvedValue({ accountDeleted: true })
    const { run, documentLoads } = await setup()

    await run((a) => a.removeMember.mutateAsync({ id: SELF }))

    expect(deleteUser).toHaveBeenCalledWith({ data: { orgId: ORG } })
    expect(removeMember).not.toHaveBeenCalled()
    expect(documentLoads).toEqual([SERVER_ROUTES.API_AUTH_LOGOUT])
  })

  it('removeMember on the caller with another firm lands on /firms without signing out', async () => {
    vi.mocked(deleteUser).mockResolvedValue({ accountDeleted: false })
    const { run, router, documentLoads } = await setup()

    await run((a) => a.removeMember.mutateAsync({ id: SELF }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/firms'))
    expect(documentLoads).toEqual([])
  })

  it('a failed removeMember refreshes the members list, shows no success toast and keeps the error inline', async () => {
    vi.mocked(removeMember).mockRejectedValue(
      new AppError('INTERNAL_ERROR', 'partial')
    )
    const { invalidate, run, queryClient, documentLoads } = await setup()

    await run((a) => a.removeMember.mutateAsync({ id: OTHER }))

    const [mutation] = queryClient.getMutationCache().getAll()
    expect(mutation?.meta).toEqual({ inlineError: true })
    expect(invalidatedKeys(invalidate)).toEqual([
      membersQueryOptions(ORG).queryKey
    ])
    expect(toast.success).not.toHaveBeenCalled()
    expect(documentLoads).toEqual([])
  })
})

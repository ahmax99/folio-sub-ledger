import { AppError, MEMBER_MESSAGES } from '@shared/config'
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { SERVER_ROUTES } from '@/lib/routes'
import { recordDocumentLoads, renderWithProviders } from '@/test/render'
import { overServerFnWire } from '@/test/serverFnWire'

import { deleteUser } from '../../../account.functions'
import { LeaveOrDeleteAccount } from '../LeaveOrDeleteAccount'

vi.mock(
  '../../../account.functions',
  () => import('@/test/mocks/accountFunctions')
)
vi.mock('@/features/auth/auth.functions', () => ({
  fetchSessionState: vi.fn()
}))

const ORG_ID = '0193a000-0000-7000-8000-0000000000aa'

const renderCard = async (isLastFirm: boolean) => {
  const rendered = await renderWithProviders(
    <LeaveOrDeleteAccount
      firmName="Acme"
      isLastFirm={isLastFirm}
      orgId={ORG_ID}
    />
  )

  return { ...rendered, documentLoads: recordDocumentLoads(rendered.router) }
}

const confirm = async (
  user: Awaited<ReturnType<typeof renderCard>>['user'],
  label: string
) => {
  await user.click(screen.getByRole('button', { name: label }))
  const dialog = await screen.findByRole('alertdialog')
  // LoadingSwap keeps a hidden pending label inside the button's name.
  await user.click(
    within(dialog).getByRole('button', { name: new RegExp(`^${label}`) })
  )

  return dialog
}

describe('LeaveOrDeleteAccount', () => {
  beforeEach(() => {
    vi.mocked(deleteUser).mockReset()
  })

  it('shows Leave firm when the caller has another firm', async () => {
    await renderCard(false)

    expect(screen.getByRole('heading', { name: 'Leave Acme' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Leave firm' })).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull()
  })

  it('shows Delete account on the last firm', async () => {
    await renderCard(true)

    expect(
      screen.getByRole('heading', { name: 'Delete your account' })
    ).toBeDefined()
    expect(screen.getByText(/Acme is your only firm/)).toBeDefined()
  })

  it('names the firm in the confirmation and sends nothing on Cancel', async () => {
    const { user } = await renderCard(false)

    await user.click(screen.getByRole('button', { name: 'Leave firm' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Leave Acme?')).toBeDefined()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('accountDeleted false navigates to /firms and does not sign out', async () => {
    vi.mocked(deleteUser).mockResolvedValue({ accountDeleted: false })
    const { user, router, documentLoads } = await renderCard(false)

    await confirm(user, 'Leave firm')

    expect(deleteUser).toHaveBeenCalledWith({ data: { orgId: ORG_ID } })
    await waitFor(() => expect(router.state.location.pathname).toBe('/firms'))
    expect(documentLoads).toEqual([])
  })

  it('accountDeleted true signs out', async () => {
    vi.mocked(deleteUser).mockResolvedValue({ accountDeleted: true })
    const { user, documentLoads } = await renderCard(true)

    await confirm(user, 'Delete account')

    await waitFor(() =>
      expect(documentLoads).toEqual([SERVER_ROUTES.API_AUTH_LOGOUT])
    )
  })

  it('follows the response, not the count it showed', async () => {
    vi.mocked(deleteUser).mockResolvedValue({ accountDeleted: true })
    const { user, documentLoads } = await renderCard(false)

    await confirm(user, 'Leave firm')

    await waitFor(() =>
      expect(documentLoads).toEqual([SERVER_ROUTES.API_AUTH_LOGOUT])
    )
  })

  it('shows a refused leave in the confirmation dialog, not as a toast', async () => {
    vi.mocked(deleteUser).mockRejectedValue(
      overServerFnWire(new AppError('BAD_REQUEST', MEMBER_MESSAGES.lastOwner))
    )
    const { user, router, queryClient, documentLoads } = await renderCard(false)

    const dialog = await confirm(user, 'Leave firm')

    // The dialog stays open on failure, so the error shows where the user is looking.
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      MEMBER_MESSAGES.lastOwner
    )
    // The MutationCache toasts every failure without this flag.
    expect(queryClient.getMutationCache().getAll()[0]?.meta).toEqual({
      inlineError: true
    })
    expect(router.state.location.pathname).toBe('/')
    expect(documentLoads).toEqual([])
  })

  it('shows no error before a leave fails', async () => {
    await renderCard(false)

    expect(screen.queryByRole('alert')).toBeNull()
  })
})

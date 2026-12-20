import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'

import { AppError, PORTFOLIO_MESSAGES } from '@shared/config'
import { screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { showError } from '@/features/error/lib/showError'
import { createQueryClient } from '@/lib/queryClient'
import { renderWithProviders } from '@/test/render'

import { createPortfolio } from '../../../portfolios.functions'
import { CreatePortfolioDialog } from '../CreatePortfolioDialog'

vi.mock('../../../portfolios.functions', () => ({
  createPortfolio: vi.fn(),
  fetchPortfolios: vi.fn()
}))
vi.mock('@/features/organization/organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))
vi.mock('@/features/error/lib/showError', () => ({ showError: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const ORG = '0193a000-0000-7000-8000-0000000000aa'
const NAME = 'Rowan Street Dental LLC'
const created = {
  id: '0193a000-0000-7000-8000-000000000101',
  name: NAME,
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
}

const setup = async () => {
  const onOpenChange = vi.fn()
  const rendered = await renderWithProviders(
    <CreatePortfolioDialog onOpenChange={onOpenChange} open orgId={ORG} />
  )
  const input = await screen.findByLabelText('Portfolio name')
  const submit = () =>
    rendered.user.click(
      screen.getByRole('button', { name: /^Create portfolio/ })
    )

  return { ...rendered, onOpenChange, input, submit }
}

const FAILED =
  "We couldn't create this portfolio. Check your connection and try again."

const Harness = () => {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button onClick={() => setOpen(true)} type="button">
        Open
      </button>
      <CreatePortfolioDialog onOpenChange={setOpen} open={open} orgId={ORG} />
    </>
  )
}

// Opens the dialog, types NAME and submits it once with `error` as the result.
const failOnce = async (error: Error) => {
  vi.mocked(createPortfolio).mockRejectedValueOnce(error)
  const { user } = await renderWithProviders(
    // The app's own client, so a failure takes the real reporting path.
    <QueryClientProvider client={createQueryClient()}>
      <Harness />
    </QueryClientProvider>
  )
  const open = async () => {
    await user.click(screen.getByRole('button', { name: 'Open' }))

    return screen.findByLabelText<HTMLInputElement>('Portfolio name')
  }
  const submit = () =>
    user.click(screen.getByRole('button', { name: /^Create portfolio/ }))
  const input = await open()
  await user.type(input, NAME)
  await submit()
  const alert = await screen.findByRole('alert')

  return { user, open, input, submit, alert }
}

beforeEach(() => {
  vi.mocked(createPortfolio).mockReset()
  vi.mocked(showError).mockClear()
  vi.mocked(toast.error).mockClear()
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.restoreAllMocks()
})

describe('CreatePortfolioDialog', () => {
  it('opens with focus in the Portfolio name field', async () => {
    const { input } = await setup()

    await waitFor(() => expect(document.activeElement).toBe(input))
    expect(screen.getByRole('dialog', { name: 'New portfolio' })).toBeDefined()
  })

  it("an empty name shows 'Enter a portfolio name.' and sends no request", async () => {
    const { submit } = await setup()

    await submit()

    expect(
      await screen.findByText(PORTFOLIO_MESSAGES.nameRequired)
    ).toBeDefined()
    expect(createPortfolio).not.toHaveBeenCalled()
  })

  it('a valid name calls createPortfolio with { name, orgId } and closes on success', async () => {
    vi.mocked(createPortfolio).mockResolvedValue({
      status: 'created',
      portfolio: created
    })
    const { user, input, submit, onOpenChange } = await setup()

    await user.type(input, `  ${NAME} `)
    await submit()

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(createPortfolio).toHaveBeenCalledWith({
      data: { name: NAME, orgId: ORG }
    })
  })

  it('a 409 shows the taken-name error on the name field, keeps the typed name and stays open, with no toast', async () => {
    vi.mocked(createPortfolio).mockResolvedValue({ status: 'name_taken' })
    const { user, input, submit, onOpenChange } = await setup()

    await user.type(input, NAME)
    await submit()

    expect(await screen.findByText(PORTFOLIO_MESSAGES.nameTaken)).toBeDefined()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect((input as HTMLInputElement).value).toBe(NAME)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(showError).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('an empty or taken name returns focus to the name field', async () => {
    vi.mocked(createPortfolio).mockResolvedValue({ status: 'name_taken' })
    const { user, input, submit } = await setup()

    await submit()
    await screen.findByText(PORTFOLIO_MESSAGES.nameRequired)
    expect(document.activeElement).toBe(input)

    await user.type(input, NAME)
    await submit()
    await screen.findByText(PORTFOLIO_MESSAGES.nameTaken)
    expect(document.activeElement).toBe(input)
  })

  it('a create while offline runs at once instead of pausing with the dialog locked', async () => {
    onlineManager.setOnline(false)
    vi.mocked(createPortfolio).mockRejectedValue(new Error('Failed to fetch'))
    const { user, input, submit } = await setup()

    await user.type(input, NAME)
    await submit()

    await waitFor(() => expect(createPortfolio).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' })
          .disabled
      ).toBe(false)
    )
  })

  it('editing the name after a 409 clears the error', async () => {
    vi.mocked(createPortfolio).mockResolvedValue({ status: 'name_taken' })
    const { user, input, submit } = await setup()

    await user.type(input, NAME)
    await submit()
    await screen.findByText(PORTFOLIO_MESSAGES.nameTaken)

    await user.type(input, ' II')

    await waitFor(() =>
      expect(screen.queryByText(PORTFOLIO_MESSAGES.nameTaken)).toBeNull()
    )
    expect(input.getAttribute('aria-invalid')).toBe('false')
  })

  it('Cancel, Escape and the Close button call onOpenChange(false) and never call createPortfolio', async () => {
    const { user, onOpenChange } = await setup()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(onOpenChange).toHaveBeenCalledTimes(3)
    expect(onOpenChange).toHaveBeenNthCalledWith(3, false)
    expect(createPortfolio).not.toHaveBeenCalled()
  })

  it('while the create is in flight, Create portfolio is disabled and a second click sends nothing', async () => {
    vi.mocked(createPortfolio).mockReturnValue(new Promise(() => {}))
    const { user, input, submit } = await setup()

    await user.type(input, NAME)
    await submit()
    await submit()

    expect(createPortfolio).toHaveBeenCalledTimes(1)
    expect(
      (
        screen.getByRole('button', {
          name: /Create portfolio/
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
  })

  it('a failed create writes nothing to localStorage, sessionStorage or console', async () => {
    vi.mocked(createPortfolio).mockRejectedValue(new AppError('INTERNAL_ERROR'))
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => {})
    )
    const { user, input, submit } = await setup()

    await user.type(input, NAME)
    await submit()
    await waitFor(() => expect(createPortfolio).toHaveBeenCalledTimes(1))
    expect((input as HTMLInputElement).value).toBe(NAME)

    const calls = [setItem, ...logs].flatMap((spy) => spy.mock.calls)
    expect(JSON.stringify(calls)).not.toContain(NAME)
    expect(screen.getByRole('alert').textContent).not.toContain(NAME)
    expect(window.location.href).not.toContain('Rowan')
  })
})

describe('a failed create', () => {
  it.each([
    ['no connection', new Error('Failed to fetch')],
    ['a server error', new AppError('INTERNAL_ERROR')]
  ])(
    'after %s shows the fixed message in the dialog, with no error screen or toast',
    async (_label, error) => {
      const { alert } = await failOnce(error)

      expect(alert.textContent).toBe(FAILED)
      expect(screen.getByRole('dialog').contains(alert)).toBe(true)
      expect(showError).not.toHaveBeenCalled()
      expect(toast.error).not.toHaveBeenCalled()
    }
  )

  it('keeps the typed name and focuses the field, which is not invalid', async () => {
    const { input } = await failOnce(new Error('Failed to fetch'))

    expect(input.value).toBe(NAME)
    await waitFor(() => expect(document.activeElement).toBe(input))
    expect(input.getAttribute('aria-invalid')).not.toBe('true')
  })

  it('can be retried: the message goes while the create runs, then the dialog closes', async () => {
    const { submit } = await failOnce(new Error('Failed to fetch'))
    const second =
      Promise.withResolvers<Awaited<ReturnType<typeof createPortfolio>>>()
    vi.mocked(createPortfolio).mockReturnValueOnce(second.promise)

    await submit()

    await waitFor(() => expect(createPortfolio).toHaveBeenCalledTimes(2))
    expect(createPortfolio).toHaveBeenLastCalledWith({
      data: { name: NAME, orgId: ORG }
    })
    expect(screen.queryByRole('alert')).toBeNull()

    second.resolve({ status: 'created', portfolio: created })

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('hides the message once the name is edited', async () => {
    const { user, input } = await failOnce(new Error('Failed to fetch'))

    await user.type(input, ' II')

    await waitFor(() => expect(screen.queryByText(FAILED)).toBeNull())
    expect(input.value).toBe(`${NAME} II`)
  })

  it('leaves no message behind when the dialog is closed and opened again', async () => {
    const { user, open } = await failOnce(new Error('Failed to fetch'))

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const input = await open()

    expect(screen.queryByText(FAILED)).toBeNull()
    expect(input.value).toBe('')
  })

  it('followed by a taken name shows only the field error', async () => {
    const { submit } = await failOnce(new Error('Failed to fetch'))
    vi.mocked(createPortfolio).mockResolvedValueOnce({ status: 'name_taken' })

    await submit()

    await screen.findByText(PORTFOLIO_MESSAGES.nameTaken)
    expect(screen.queryByText(FAILED)).toBeNull()
  })
})

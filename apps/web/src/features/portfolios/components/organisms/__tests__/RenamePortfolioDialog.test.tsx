import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { AppError, PORTFOLIO_MESSAGES } from '@shared/config'
import { screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { showError } from '@/features/error/lib/showError'
import { createQueryClient } from '@/lib/queryClient'
import { renderWithProviders } from '@/test/render'

import { renamePortfolio } from '../../../portfolios.functions'
import { RenamePortfolioDialog } from '../RenamePortfolioDialog'

vi.mock('../../../portfolios.functions', () => ({
  createPortfolio: vi.fn(),
  fetchPortfolio: vi.fn(),
  fetchPortfolios: vi.fn(),
  renamePortfolio: vi.fn()
}))
vi.mock('@/features/organization/organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))
vi.mock('@/features/error/lib/showError', () => ({ showError: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const ORG = '0193a000-0000-7000-8000-0000000000aa'
const NEW_NAME = 'Rowan Street Dental PLLC'
const FAILED =
  "We couldn't rename this portfolio. Check your connection and try again."
const portfolio = {
  id: '0193a000-0000-7000-8000-000000000101',
  name: 'Rowan Street Dental LLC',
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
}

const Harness = () => {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button onClick={() => setOpen(true)} ref={triggerRef} type="button">
        Open
      </button>
      <RenamePortfolioDialog
        finalFocus={triggerRef}
        onOpenChange={setOpen}
        open={open}
        orgId={ORG}
        portfolio={portfolio}
      />
    </>
  )
}

const setup = async () => {
  const rendered = await renderWithProviders(
    // The app's own client, so a failure takes the real reporting path.
    <QueryClientProvider client={createQueryClient()}>
      <Harness />
    </QueryClientProvider>
  )
  const { user } = rendered
  const trigger = screen.getByRole('button', { name: 'Open' })
  const open = async () => {
    await user.click(trigger)

    return screen.findByLabelText<HTMLInputElement>('Portfolio name')
  }
  const type = async (input: HTMLInputElement, name: string) => {
    await user.clear(input)
    if (name) await user.type(input, name)
  }
  const save = () =>
    user.click(screen.getByRole('button', { name: /Save name/ }))

  return { ...rendered, trigger, input: await open(), open, type, save }
}

const closed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

beforeEach(() => {
  vi.mocked(renamePortfolio).mockReset()
  vi.mocked(showError).mockClear()
  vi.mocked(toast.error).mockClear()
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.restoreAllMocks()
})

describe('RenamePortfolioDialog', () => {
  it('keeps the current name in view, and in the dialog description, while another is typed', async () => {
    const { open, type } = await setup()
    await type(await open(), NEW_NAME)

    expect(screen.getByText(`Current name: ${portfolio.name}`)).toBeDefined()
    expect(
      screen.getByRole('dialog', {
        description: new RegExp(`Current name: ${portfolio.name}$`)
      })
    ).toBeDefined()
  })

  it('opens with focus in the field, filled with the current name', async () => {
    const { input } = await setup()

    expect(
      screen.getByRole('dialog', { name: 'Rename portfolio' })
    ).toBeDefined()
    expect(input.value).toBe(portfolio.name)
    await waitFor(() => expect(document.activeElement).toBe(input))
  })

  it("an empty name shows 'Enter a portfolio name.' and sends nothing", async () => {
    const { input, type, save } = await setup()

    await type(input, '')
    await save()

    expect(
      await screen.findByText(PORTFOLIO_MESSAGES.nameRequired)
    ).toBeDefined()
    expect(renamePortfolio).not.toHaveBeenCalled()
  })

  it('a new name is sent trimmed with both ids, then the dialog closes and focus returns to the trigger', async () => {
    vi.mocked(renamePortfolio).mockResolvedValue({
      status: 'renamed',
      portfolio: { ...portfolio, name: NEW_NAME }
    })
    const { trigger, input, type, save } = await setup()

    await type(input, `  ${NEW_NAME} `)
    await save()

    await closed()
    expect(renamePortfolio).toHaveBeenCalledWith({
      data: { orgId: ORG, portfolioId: portfolio.id, name: NEW_NAME }
    })
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it.each([portfolio.name, `  ${portfolio.name}  `])(
    'an unchanged name (%j) closes and sends nothing',
    async (name) => {
      const { input, type, save } = await setup()

      await type(input, name)
      await save()

      await closed()
      expect(renamePortfolio).not.toHaveBeenCalled()
    }
  )

  it('a taken name shows on the field, keeps the typed name and stays open; editing clears it', async () => {
    vi.mocked(renamePortfolio).mockResolvedValue({ status: 'name_taken' })
    const { user, input, type, save } = await setup()

    await type(input, NEW_NAME)
    await save()

    expect(await screen.findByText(PORTFOLIO_MESSAGES.nameTaken)).toBeDefined()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.value).toBe(NEW_NAME)
    expect(document.activeElement).toBe(input)
    expect(showError).not.toHaveBeenCalled()

    await user.type(input, ' II')
    await waitFor(() =>
      expect(screen.queryByText(PORTFOLIO_MESSAGES.nameTaken)).toBeNull()
    )
  })

  it('while in flight, Save name is disabled, a second click sends nothing and Esc does not close', async () => {
    vi.mocked(renamePortfolio).mockReturnValue(new Promise(() => {}))
    const { user, input, type, save } = await setup()

    await type(input, NEW_NAME)
    await save()
    await save()
    await user.keyboard('{Escape}')

    expect(renamePortfolio).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: /Save name/ })
        .disabled
    ).toBe(true)
    expect(screen.getByRole('dialog')).toBeDefined()
  })

  it('Cancel and Esc send nothing, return focus to the trigger, and reopening shows the saved name', async () => {
    const { user, trigger, open, type, input } = await setup()
    const leaveBy = [
      () => user.click(screen.getByRole('button', { name: 'Cancel' })),
      () => user.keyboard('{Escape}')
    ]

    let field = input
    for (const leave of leaveBy) {
      await type(field, NEW_NAME)
      await leave()
      await closed()
      await waitFor(() => expect(document.activeElement).toBe(trigger))
      field = await open()
      expect(field.value).toBe(portfolio.name)
    }
    expect(renamePortfolio).not.toHaveBeenCalled()
  })

  it.each(['FORBIDDEN', 'INTERNAL_ERROR'] as const)(
    'a %s shows the failure in the dialog, keeps the typed name, and puts no name outside the form',
    async (code) => {
      vi.mocked(renamePortfolio).mockRejectedValue(new AppError(code))
      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
        (method) => vi.spyOn(console, method).mockImplementation(() => {})
      )
      const { input, type, save } = await setup()

      await type(input, NEW_NAME)
      await save()

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBe(FAILED)
      expect(screen.getByRole('dialog').contains(alert)).toBe(true)
      expect(showError).not.toHaveBeenCalled()
      expect(input.value).toBe(NEW_NAME)
      expect(toast.success).not.toHaveBeenCalled()
      const outside = [
        ...[setItem, ...logs, vi.mocked(toast.error)].flatMap(
          (spy) => spy.mock.calls as unknown[]
        ),
        alert.textContent,
        window.location.href,
        document.title
      ]
      expect(JSON.stringify(outside)).not.toContain('Rowan')
    }
  )

  it('offline, shows the failure in the dialog, and Save name sends the rename again', async () => {
    onlineManager.setOnline(false)
    vi.mocked(renamePortfolio).mockRejectedValueOnce(
      new Error('Failed to fetch')
    )
    const { input, type, save } = await setup()

    await type(input, NEW_NAME)
    await save()

    expect((await screen.findByRole('alert')).textContent).toBe(FAILED)
    expect(showError).not.toHaveBeenCalled()
    expect(input.value).toBe(NEW_NAME)

    onlineManager.setOnline(true)
    vi.mocked(renamePortfolio).mockResolvedValueOnce({
      status: 'renamed',
      portfolio: { ...portfolio, name: NEW_NAME }
    })
    await save()

    await closed()
    expect(renamePortfolio).toHaveBeenCalledTimes(2)
    expect(renamePortfolio).toHaveBeenLastCalledWith({
      data: { orgId: ORG, portfolioId: portfolio.id, name: NEW_NAME }
    })
  })
})

import { onlineManager, QueryClientProvider } from '@tanstack/react-query'

import { AppError } from '@shared/config'
import { act, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { errorStore } from '@/features/error/stores/errorStore'
import { createQueryClient } from '@/lib/queryClient'
import { testUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'
import { overServerFnWire } from '@/test/serverFnWire'

import { FirmChooser } from '../../components/organisms/FirmChooser'
import { FirmSwitcher } from '../../components/organisms/FirmSwitcher'
import { recordFirmSwitch } from '../../organization.functions'

vi.mock('../../organization.functions', () => ({ recordFirmSwitch: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

const FAILED =
  "We couldn't open that firm. Check your connection and try again."
const firms = [
  { id: testUser.orgId, name: 'Acme', role: 'OWNER' as const },
  {
    id: '0193a000-0000-7000-8000-0000000000bb',
    name: 'Bolt',
    role: 'ANALYST' as const
  }
]

const render = (ui: React.ReactNode) =>
  renderWithProviders(
    // The app's own client, so a failure takes the real reporting path.
    <QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>
  )

const switcher = async () => {
  const rendered = await render(<FirmSwitcher firms={firms} user={testUser} />)
  const control = () =>
    screen.getByRole<HTMLButtonElement>('button', { name: /^Switch firm/ })
  const choose = async () => {
    await rendered.user.click(control())
    await rendered.user.click(
      await screen.findByRole('menuitemradio', { name: /Bolt/ })
    )
  }

  return { ...rendered, control, choose }
}

const chooser = async () => {
  const rendered = await render(<FirmChooser firms={firms} />)
  const control = () =>
    screen.getByRole<HTMLButtonElement>('button', { name: /Bolt/ })

  return { ...rendered, control, choose: () => rendered.user.click(control()) }
}

beforeEach(() => {
  vi.mocked(recordFirmSwitch).mockReset()
  vi.mocked(toast.error).mockClear()
  errorStore.actions.clearError()
})

afterEach(() => {
  onlineManager.setOnline(true)
})

describe.each([
  ['the firm switcher', switcher],
  ['the firm chooser', chooser]
])('a failed switch from %s', (_label, setup) => {
  it('offline, fails at once with a message and never runs on reconnect', async () => {
    onlineManager.setOnline(false)
    vi.mocked(recordFirmSwitch).mockRejectedValueOnce(
      new Error('Failed to fetch')
    )
    const { router, control, choose } = await setup()

    await choose()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(FAILED))
    await waitFor(() => expect(control().disabled).toBe(false))

    vi.mocked(recordFirmSwitch).mockResolvedValue(undefined)
    await act(async () => {
      onlineManager.setOnline(true)
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

    expect(recordFirmSwitch).toHaveBeenCalledTimes(1)
    expect(router.state.location.pathname).toBe('/')
  })

  it('shows one message and no error screen, and choosing again opens the firm', async () => {
    vi.mocked(recordFirmSwitch)
      .mockRejectedValueOnce(overServerFnWire(new AppError('INTERNAL_ERROR')))
      .mockResolvedValueOnce(undefined)
    const { router, choose } = await setup()

    await choose()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(FAILED))
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(errorStore.state.error).toBeUndefined()

    await choose()

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/firms/${firms[1]?.id}`)
    )
  })

  it('keeps the specific message when the firm refuses the caller', async () => {
    vi.mocked(recordFirmSwitch).mockRejectedValueOnce(
      overServerFnWire(new AppError('NOT_FOUND', 'Firm not found'))
    )
    const { choose } = await setup()

    await choose()

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Firm not found')
    )
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(errorStore.state.error).toBeUndefined()
  })
})

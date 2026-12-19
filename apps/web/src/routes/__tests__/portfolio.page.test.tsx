import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'

import type { Portfolio, Role } from '@shared/config'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'
import { portfolioQueryOptions } from '@/features/portfolios/lib/queries'
import {
  fetchPortfolio,
  fetchPortfolios,
  renamePortfolio
} from '@/features/portfolios/portfolios.functions'
import type { RenamePortfolioOutcome } from '@/features/portfolios/schemas/portfolio.schema'
import { testUser } from '@/test/fixtures'
import { loadAt, testFirm } from '@/test/router'

vi.mock('@/features/portfolios/portfolios.functions', () => ({
  fetchPortfolio: vi.fn(),
  fetchPortfolios: vi.fn(),
  createPortfolio: vi.fn(),
  renamePortfolio: vi.fn()
}))
vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))
vi.mock('@/features/error/lib/showError', () => ({ showError: vi.fn() }))
// The real route tree: its devtools can't tear down in jsdom, and server env is not set here.
vi.mock('@tanstack/react-devtools', () => ({ TanStackDevtools: () => null }))
vi.mock('@/config/env.server', () => ({
  env: {
    BACKEND_INTERNAL_URL: 'http://backend.test/api/v1',
    NODE_ENV: 'production',
    SESSION_SECRET: 'test-session-secret-at-least-32-characters'
  }
}))

const A = testUser.orgId
const B = '019a0000-0000-7000-8000-0000000000bb'
const UNKNOWN = '019a0000-0000-7000-8000-0000000000ff'
const NORTHWIND = 'Northwind Accounting'
const SOUTHGATE = 'Southgate Partners LLP'
const portfolio = (n: number, name: string) => ({
  id: `019a0000-0000-7000-8000-00000000010${n}`,
  name,
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
})
const acme = portfolio(1, 'Acme Trust')
const bolt = portfolio(2, 'Bolt LLC')
const south = portfolio(3, 'Southern Dental')
const byFirm: Record<string, Portfolio[]> = { [A]: [acme, bolt], [B]: [south] }

const pathTo = (orgId: string, id: string) => `/firms/${orgId}/portfolios/${id}`
const member = (orgId: string, name: string) => ({
  ...testUser,
  orgId,
  organization: { id: orgId, name }
})

const open = async (path: string, role: Role = 'OWNER') => {
  const { router, queryClient } = await loadAt(path, {
    firms: [
      { ...testFirm, role },
      { id: B, name: SOUTHGATE, role: 'OWNER' }
    ],
    members: [{ ...member(A, NORTHWIND), role }, member(B, SOUTHGATE)]
  })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
    // The tree holds <html>: inside the default div, an open dialog never settles in jsdom.
    { container: document }
  )
  await act(() => router.load())
  const go = (to: string) =>
    act(async () => {
      router.history.push(to)
      await router.load()
    })

  return { router, queryClient, user, go }
}

type Page = Awaited<ReturnType<typeof open>>

const heading = (name: string) =>
  screen.findByRole('heading', { level: 1, name })

const openForm = async ({ user }: Page) => {
  await user.click(screen.getByRole('button', { name: 'Rename portfolio' }))

  return screen.findByLabelText<HTMLInputElement>('Portfolio name')
}

const rename = async (page: Page, name: string) => {
  const input = await openForm(page)
  await page.user.clear(input)
  await page.user.type(input, name)
  await page.user.click(screen.getByRole('button', { name: /Save name/ }))
}

beforeEach(() => {
  vi.mocked(captureError).mockClear()
  vi.mocked(renamePortfolio).mockReset()
  vi.mocked(fetchPortfolios)
    .mockReset()
    .mockImplementation(async ({ data }) => byFirm[data.orgId] ?? [])
  vi.mocked(fetchPortfolio)
    .mockReset()
    .mockImplementation(
      async ({ data }) =>
        byFirm[data.orgId]?.find(({ id }) => id === data.portfolioId) ?? null
    )
})

describe('the portfolio page', () => {
  it('shows the client, the firm and the way back, and keeps the name out of the title', async () => {
    await open(pathTo(A, acme.id))

    await heading(acme.name)
    expect(screen.getByText(`Client of ${NORTHWIND}`)).toBeDefined()
    expect(
      screen
        .getByRole('link', { name: 'Back to Portfolios' })
        .getAttribute('href')
    ).toBe(`/firms/${A}/portfolios`)
    expect(document.title).toContain('Portfolio')
    expect(document.title).not.toContain('Acme')
  })

  it("an unknown id, a malformed id and another firm's id all render the same not-found page, unreported", async () => {
    const page = await open(pathTo(A, UNKNOWN))
    await heading('Page not found')
    const shown = () => [
      document.querySelector('[data-slot="not-found"]')?.innerHTML,
      document.querySelector('header')?.textContent
    ]
    const first = shown()

    for (const id of ['not-an-id', south.id]) {
      await page.go(pathTo(A, acme.id))
      await heading(acme.name)
      await page.go(pathTo(A, id))
      await heading('Page not found')
      expect(shown()).toEqual(first)
      expect(document.querySelector('[data-slot="route-error"]')).toBeNull()
    }
    expect(captureError).not.toHaveBeenCalled()
  })

  it('a Reviewer gets the very page an unknown id gives, with the header and a way to their firms', async () => {
    const shown = () =>
      document.querySelector('[data-slot="not-found"]')?.innerHTML
    // An Owner in firm B and a Reviewer in firm A.
    const page = await open(pathTo(B, UNKNOWN), 'REVIEWER')
    await heading('Page not found')
    const unknown = shown()

    await page.go(pathTo(A, acme.id))
    await heading('Page not found')

    expect(shown()).toBe(unknown)
    expect(
      screen.getByText(
        "This page doesn't exist, or you don't have access to it. If you need access, ask an Owner of your firm."
      )
    ).toBeDefined()
    expect(
      screen.getByText('Go to your firms').closest('a')?.getAttribute('href')
    ).toBe('/firms')
    expect(document.querySelector('header')?.textContent).toContain(NORTHWIND)
    expect(fetchPortfolio).toHaveBeenCalledTimes(1)
    expect(captureError).not.toHaveBeenCalled()
  })

  it("an edited rename form closes on the way to another portfolio, and opens there with that one's name", async () => {
    const page = await open(pathTo(A, acme.id))
    await page.user.type(await openForm(page), ' edited')

    await page.go(pathTo(A, bolt.id))

    await heading(bolt.name)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect((await openForm(page)).value).toBe(bolt.name)
    expect(document.body.textContent).not.toContain(acme.name)
  })

  it('a rename that answers after the user moved on changes only the portfolio it was sent for', async () => {
    let answer: (outcome: RenamePortfolioOutcome) => void = () => {}
    vi.mocked(renamePortfolio).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      })
    )
    const page = await open(pathTo(A, acme.id))
    await rename(page, 'Acme Family Trust')
    await page.go(pathTo(A, bolt.id))
    await heading(bolt.name)
    const form = await openForm(page)

    const renamed = { ...acme, name: 'Acme Family Trust' }
    await act(async () => answer({ status: 'renamed', portfolio: renamed }))

    expect(renamePortfolio).toHaveBeenCalledWith({
      data: { orgId: A, portfolioId: acme.id, name: renamed.name }
    })
    expect(form.value).toBe(bolt.name)
    expect(document.body.textContent).not.toContain('Acme')
    const cached = (id: string) =>
      page.queryClient.getQueryData(portfolioQueryOptions(A, id).queryKey)
    expect(cached(bolt.id)).toEqual(bolt)
    expect(cached(acme.id)).toEqual(renamed)
  })

  it('a rename of a portfolio that is gone turns the page into not-found, unreported', async () => {
    vi.mocked(renamePortfolio).mockResolvedValue({ status: 'not_found' })
    const page = await open(pathTo(A, acme.id))

    await rename(page, 'Acme Family Trust')

    await heading('Page not found')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.body.textContent).not.toContain('Acme')
    expect(captureError).not.toHaveBeenCalled()
  })

  it.each([
    ['loads', () => {}],
    [
      'fails to load',
      () =>
        vi
          .mocked(fetchPortfolio)
          .mockImplementation(({ data }) =>
            data.orgId === A
              ? Promise.resolve(acme)
              : Promise.reject(new Error('Down'))
          )
    ]
  ])(
    "another firm's portfolio page that %s shows neither the first firm's line nor its client",
    async (_, arrange) => {
      arrange()
      const page = await open(pathTo(A, acme.id))
      await heading(acme.name)

      await page.go(pathTo(B, south.id))

      await screen.findByText(
        new RegExp(`Client of ${SOUTHGATE}|couldn't load this portfolio`)
      )
      expect(document.body.textContent).not.toContain(`Client of ${NORTHWIND}`)
      expect(document.body.textContent).not.toContain(acme.name)
    }
  )

  it('a rename shows in the list, which never renders the old name', async () => {
    const renamed = { ...acme, name: 'Zenith Trust' }
    const page = await open(`/firms/${A}/portfolios`)
    await heading('Portfolios')
    await page.go(pathTo(A, acme.id))
    vi.mocked(renamePortfolio).mockResolvedValue({
      status: 'renamed',
      portfolio: renamed
    })
    vi.mocked(fetchPortfolios).mockResolvedValue([bolt, renamed])
    await rename(page, renamed.name)
    await heading(renamed.name)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    const stale: string[] = []
    const observer = new MutationObserver(() => {
      if (document.body.textContent?.includes(acme.name)) stale.push('old name')
    })
    observer.observe(document.body, { childList: true, subtree: true })
    await page.user.click(
      screen.getByRole('link', { name: 'Back to Portfolios' })
    )
    await heading('Portfolios')
    observer.disconnect()

    expect(screen.getByRole('cell', { name: renamed.name })).toBeDefined()
    expect(stale).toEqual([])
  })

  it('a failed load keeps the way back and offers a retry, with no name in the title', async () => {
    vi.mocked(fetchPortfolio).mockRejectedValue(new Error('Down'))

    await open(pathTo(A, acme.id))

    await heading("We couldn't load this portfolio")
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDefined()
    expect(
      screen.getByRole('link', { name: 'Back to Portfolios' })
    ).toBeDefined()
    expect(document.title).not.toContain('Acme')
  })

  it('a slow load shows the skeleton with the way back', async () => {
    const page = await open(`/firms/${A}/portfolios`)
    await heading('Portfolios')
    vi.mocked(fetchPortfolio).mockReturnValue(new Promise(() => {}))

    act(() => page.router.history.push(pathTo(A, acme.id)))

    expect(
      await screen.findByLabelText('Loading portfolio', undefined, {
        timeout: 3000
      })
    ).toBeDefined()
    expect(
      screen.getByRole('link', { name: 'Back to Portfolios' })
    ).toBeDefined()
  })
})

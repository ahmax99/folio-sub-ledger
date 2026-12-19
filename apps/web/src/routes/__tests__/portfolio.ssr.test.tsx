// @vitest-environment node
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'

import { beforeEach, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'
import { fetchPortfolio } from '@/features/portfolios/portfolios.functions'
import { testUser } from '@/test/fixtures'
import { loadAt } from '@/test/router'

vi.mock('@/features/portfolios/portfolios.functions', () => ({
  fetchPortfolio: vi.fn(),
  fetchPortfolios: vi.fn(),
  createPortfolio: vi.fn(),
  renamePortfolio: vi.fn()
}))
vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))
vi.mock('@tanstack/react-devtools', () => ({ TanStackDevtools: () => null }))

const acme = {
  id: '019a0000-0000-7000-8000-000000000101',
  name: 'Acme Trust',
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
}

const serverRender = async (id: string) => {
  const { router, queryClient } = await loadAt(
    `/firms/${testUser.orgId}/portfolios/${id}`
  )

  return renderToString(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  vi.mocked(fetchPortfolio).mockReset()
  vi.mocked(captureError).mockClear()
})

it('the server renders the client name for a portfolio of this firm', async () => {
  vi.mocked(fetchPortfolio).mockResolvedValue(acme)

  expect(await serverRender(acme.id)).toContain('Acme Trust')
})

it.each([acme.id, 'not-an-id'])(
  'the server renders not-found for %s when this firm has no such portfolio',
  async (id) => {
    vi.mocked(fetchPortfolio).mockResolvedValue(null)

    const html = await serverRender(id)

    expect(html).toContain('Page not found')
    expect(html).not.toContain('route-error')
    expect(captureError).not.toHaveBeenCalled()
  }
)

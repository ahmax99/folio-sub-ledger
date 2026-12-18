import type { Portfolio } from '@shared/config'
import { describe, expect, it, vi } from 'vite-plus/test'

import { routes } from '@/routes/index.js'
import { ownerPrisma } from '@/test/db.js'
import { captureEmf } from '@/test/emf.js'
import { seedOwner, seedPortfolio, send } from '@/test/fixtures.js'

interface Operation {
  parameters?: { in: string; name: string }[]
}

describe('portfolio routes in the mounted API', () => {
  it('has no route that deletes a portfolio', async () => {
    const { orgId } = await seedOwner()
    const portfolio = await seedPortfolio(orgId, 'Acme')

    const res = await send(
      routes,
      'DELETE',
      `/api/v1/portfolios/${portfolio.id}`,
      {
        token: 'test-token'
      }
    )

    expect(res.status).toBe(404)
    expect(await ownerPrisma.portfolio.count()).toBe(1)
  })

  it('takes no name in a path or query string', async () => {
    const res = await send(routes, 'GET', '/api/v1/openapi/json')
    const { paths } = (await res.json()) as {
      paths: Record<string, Record<string, Operation>>
    }

    const portfolioPaths = Object.entries(paths).filter(([path]) =>
      path.startsWith('/api/v1/portfolios')
    )
    expect(portfolioPaths.length).toBe(2)
    for (const [path, operations] of portfolioPaths) {
      expect(path).not.toMatch(/name/i)
      for (const operation of Object.values(operations))
        for (const parameter of operation.parameters ?? []) {
          expect(parameter.in).not.toBe('query')
          if (parameter.in === 'path') expect(parameter.name).toBe('id')
        }
    }
  })

  it('keeps the portfolio name out of the request metrics for create and rename', async () => {
    await seedOwner()

    const created = await send(routes, 'POST', '/api/v1/portfolios', {
      token: 'test-token',
      body: { name: 'Jane Doe' }
    })
    const { id } = (await created.json()) as Portfolio
    await send(routes, 'PATCH', `/api/v1/portfolios/${id}`, {
      token: 'test-token',
      body: { name: 'Jane Smith' }
    })

    // Request lines are written after the response; another test's late line may land too.
    const portfolioRoutes = () =>
      captureEmf()
        .requests()
        .map((line) => line['http.route'])
        .filter((route) => String(route).startsWith('/api/v1/portfolios'))
    await vi.waitFor(() => expect(portfolioRoutes()).toHaveLength(2))
    expect(portfolioRoutes()).toEqual([
      '/api/v1/portfolios/',
      '/api/v1/portfolios/:id'
    ])
    expect(captureEmf().raw().join('\n')).not.toMatch(/Jane/)
  })
})

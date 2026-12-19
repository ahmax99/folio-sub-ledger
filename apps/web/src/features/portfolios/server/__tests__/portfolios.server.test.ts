import { setResponseHeader } from '@tanstack/react-start/server'

import { PORTFOLIO_MESSAGES } from '@shared/config'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'
import { catchAsyncError } from '@/features/error/utils/catchError'
import { lastRequest, lastRoute, respondWith } from '@/test/http'

import {
  createPortfolio,
  getPortfolio,
  listPortfolios,
  renamePortfolio
} from '../portfolios.server'

vi.mock('@/lib/serverApiClient.server', async () => {
  const { testClient } = await import('@/test/http')

  return { serverAuthApiClient: testClient }
})

vi.mock('@tanstack/react-start/server', () => ({
  setResponseHeader: vi.fn()
}))

vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))

const ORG_ID = '0193a000-0000-7000-8000-0000000000aa'
const NAME = 'Rowan Street Dental LLC'
const portfolio = {
  id: '0193a000-0000-7000-8000-000000000101',
  name: NAME,
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
}

const ref = { orgId: ORG_ID, portfolioId: portfolio.id }
const NEW_NAME = 'Rowan Street Dental PLLC'

beforeEach(() => {
  vi.mocked(captureError).mockClear()
})

describe('listPortfolios', () => {
  it('GETs portfolios with X-Org-Id equal to the orgId passed', async () => {
    respondWith([portfolio])

    expect(await listPortfolios(ORG_ID)).toEqual([portfolio])
    expect(lastRequest().method).toBe('GET')
    expect(lastRequest().url).toBe('http://api.test/portfolios')
    expect(lastRoute()).toBe('/api/v1/portfolios/')
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })

  it('marks the response Cache-Control: private, no-store', async () => {
    respondWith([])

    await listPortfolios(ORG_ID)

    expect(setResponseHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store'
    )
  })
})

describe('createPortfolio', () => {
  it('POSTs { name } with X-Org-Id equal to the orgId passed', async () => {
    respondWith(portfolio, 201)

    expect(await createPortfolio(ORG_ID, { name: NAME })).toEqual({
      status: 'created',
      portfolio
    })
    expect(lastRequest().method).toBe('POST')
    expect(lastRequest().url).toBe('http://api.test/portfolios')
    expect(lastRoute()).toBe('/api/v1/portfolios/')
    expect(await lastRequest().json()).toEqual({ name: NAME })
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })
})

describe('getPortfolio', () => {
  it('GETs portfolios/:id with X-Org-Id and the route template, never the id', async () => {
    respondWith(portfolio)

    expect(await getPortfolio(ref)).toEqual(portfolio)
    expect(lastRequest().method).toBe('GET')
    expect(lastRequest().url).toBe(`http://api.test/portfolios/${portfolio.id}`)
    expect(lastRoute()).toBe('/api/v1/portfolios/:id')
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })

  it('marks the response Cache-Control: private, no-store', async () => {
    respondWith(portfolio)

    await getPortfolio(ref)

    expect(setResponseHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store'
    )
  })

  it('a 404 returns null as a value and is not captured', async () => {
    respondWith({ error: { message: PORTFOLIO_MESSAGES.notFound } }, 404)

    expect(await getPortfolio(ref)).toBeNull()
    expect(captureError).not.toHaveBeenCalled()
  })
})

describe('renamePortfolio', () => {
  it('PATCHes { name } with X-Org-Id and the route template, never the id', async () => {
    const renamed = { ...portfolio, name: NEW_NAME }
    respondWith(renamed)

    expect(await renamePortfolio(ref, { name: NEW_NAME })).toEqual({
      status: 'renamed',
      portfolio: renamed
    })
    expect(lastRequest().method).toBe('PATCH')
    expect(lastRequest().url).toBe(`http://api.test/portfolios/${portfolio.id}`)
    expect(lastRoute()).toBe('/api/v1/portfolios/:id')
    expect(await lastRequest().json()).toEqual({ name: NEW_NAME })
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })

  it('marks the response Cache-Control: private, no-store', async () => {
    respondWith(portfolio)

    await renamePortfolio(ref, { name: NEW_NAME })

    expect(setResponseHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store'
    )
  })

  it.each([
    [404, PORTFOLIO_MESSAGES.notFound, 'not_found'],
    [409, PORTFOLIO_MESSAGES.nameTaken, 'name_taken']
  ])(
    'a %i returns a value and is not captured',
    async (httpStatus, message, status) => {
      respondWith({ error: { message } }, httpStatus)

      expect(await renamePortfolio(ref, { name: NEW_NAME })).toEqual({ status })
      expect(captureError).not.toHaveBeenCalled()
    }
  )
})

describe('API failures', () => {
  it('a 403 on read and on rename throws FORBIDDEN and is not captured', async () => {
    respondWith({ error: { message: PORTFOLIO_MESSAGES.cannotList } }, 403)
    const read = await catchAsyncError(getPortfolio(ref))

    respondWith({ error: { message: PORTFOLIO_MESSAGES.cannotRename } }, 403)
    const renamed = await catchAsyncError(
      renamePortfolio(ref, { name: NEW_NAME })
    )

    expect(read._unsafeUnwrapErr().code).toBe('FORBIDDEN')
    expect(renamed._unsafeUnwrapErr().code).toBe('FORBIDDEN')
    expect(captureError).not.toHaveBeenCalled()
  })

  it('a 403 passes through as a FORBIDDEN AppError and is not captured', async () => {
    respondWith({ error: { message: PORTFOLIO_MESSAGES.cannotList } }, 403)
    const listed = await catchAsyncError(listPortfolios(ORG_ID))

    respondWith({ error: { message: PORTFOLIO_MESSAGES.cannotCreate } }, 403)
    const created = await catchAsyncError(
      createPortfolio(ORG_ID, { name: NAME })
    )

    expect(listed._unsafeUnwrapErr().code).toBe('FORBIDDEN')
    expect(created._unsafeUnwrapErr().code).toBe('FORBIDDEN')
    expect(captureError).not.toHaveBeenCalled()
  })

  // An error loses its code on the way to the browser; a value does not.
  it('a 409 on create returns name_taken as a value and is not captured', async () => {
    respondWith({ error: { message: PORTFOLIO_MESSAGES.nameTaken } }, 409)

    expect(await createPortfolio(ORG_ID, { name: NAME })).toEqual({
      status: 'name_taken'
    })
    expect(captureError).not.toHaveBeenCalled()
  })

  it.each([
    ['create', () => createPortfolio(ORG_ID, { name: NAME })],
    ['rename', () => renamePortfolio(ref, { name: NAME })]
  ])('a 500 on %s is captured without the portfolio name', async (_, call) => {
    respondWith({ error: { message: 'Down' } }, 500)

    await catchAsyncError<unknown>(call())

    const [captured] = vi.mocked(captureError).mock.lastCall ?? []
    const { message, fields } = captured as {
      message: string
      fields?: unknown
    }
    const serialized = JSON.stringify({
      message,
      fields,
      ...(captured as object)
    })
    expect(captureError).toHaveBeenCalledTimes(1)
    expect(serialized).not.toContain(NAME)
  })
})

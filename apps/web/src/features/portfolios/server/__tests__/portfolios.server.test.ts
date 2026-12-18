import { setResponseHeader } from '@tanstack/react-start/server'

import { PORTFOLIO_MESSAGES } from '@shared/config'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'
import { catchAsyncError } from '@/features/error/utils/catchError'
import { lastRequest, lastRoute, respondWith } from '@/test/http'

import { createPortfolio, listPortfolios } from '../portfolios.server'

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

    expect(await createPortfolio(ORG_ID, { name: NAME })).toEqual(portfolio)
    expect(lastRequest().method).toBe('POST')
    expect(lastRequest().url).toBe('http://api.test/portfolios')
    expect(lastRoute()).toBe('/api/v1/portfolios/')
    expect(await lastRequest().json()).toEqual({ name: NAME })
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })
})

describe('API failures', () => {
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

  it("a 409 maps to CONFLICT with the API's fixed message and is not captured", async () => {
    respondWith({ error: { message: PORTFOLIO_MESSAGES.nameTaken } }, 409)

    const error = (
      await catchAsyncError(createPortfolio(ORG_ID, { name: NAME }))
    )._unsafeUnwrapErr()

    expect(error.code).toBe('CONFLICT')
    expect(error.message).toBe(PORTFOLIO_MESSAGES.nameTaken)
    expect(captureError).not.toHaveBeenCalled()
  })

  it('a 500 on create is captured without the portfolio name', async () => {
    respondWith({ error: { message: 'Down' } }, 500)

    await catchAsyncError(createPortfolio(ORG_ID, { name: NAME }))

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

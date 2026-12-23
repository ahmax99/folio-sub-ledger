import { AppError, ERROR_DEFINITIONS } from '@shared/config'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { respondWith, testClient } from '@/test/http'
import { overServerFnWire } from '@/test/serverFnWire'

import { getSessionData } from '../session.server'
import { getSessionState } from '../sessionState.server'
import { listFirms } from '../user.server'

vi.mock('../session.server', () => ({ getSessionData: vi.fn() }))
vi.mock('../token.server', () => ({
  getTokens: vi.fn(async () => ({ email: 'jane@acme.test' }))
}))
vi.mock('../user.server', () => ({ listFirms: vi.fn() }))
vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))

beforeEach(() => {
  vi.mocked(getSessionData).mockResolvedValue({ refreshToken: 'r' } as never)
})

describe('getSessionState', () => {
  it('a failed firm lookup reaches the browser as INTERNAL_ERROR without the thrown text', async () => {
    vi.mocked(listFirms).mockRejectedValue(
      new Error('Request failed: GET https://internal.example/organizations')
    )

    const error = await getSessionState().catch((rejected: Error) =>
      overServerFnWire(rejected)
    )

    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: ERROR_DEFINITIONS.INTERNAL_ERROR.message
    })
  })

  it('a failed session read reaches the browser as INTERNAL_ERROR without the thrown text', async () => {
    vi.mocked(getSessionData).mockRejectedValue(
      new Error('iron-session: password for cookie auth_session is too short')
    )

    const error = await getSessionState().catch((rejected: Error) =>
      overServerFnWire(rejected)
    )

    expect(error).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: ERROR_DEFINITIONS.INTERNAL_ERROR.message
    })
  })

  it('a backend 401 from the firm lookup reads as signed out', async () => {
    respondWith({ error: { message: 'Invalid token' } }, 401)
    vi.mocked(listFirms).mockImplementation(() =>
      testClient.get('organizations').json()
    )

    expect(await getSessionState()).toEqual({ status: 'signed-out' })
  })

  it('an UNAUTHORIZED lookup reads as signed out', async () => {
    vi.mocked(listFirms).mockRejectedValue(new AppError('UNAUTHORIZED'))

    expect(await getSessionState()).toEqual({ status: 'signed-out' })
  })
})

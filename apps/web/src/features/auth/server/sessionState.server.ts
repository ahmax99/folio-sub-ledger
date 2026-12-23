import { AppError } from '@shared/config'

import { callApi } from '@/features/error/lib/handleApiError'

import { type SessionState, toSessionState } from '../lib/access'

import { getSessionData } from './session.server'
import { getTokens } from './token.server'
import { listFirms } from './user.server'

export const getSessionState = async (): Promise<SessionState> => {
  const session = await getSessionData()
  if (!session.refreshToken) return { status: 'signed-out' }

  // callApi maps any failure to an AppError, so no thrown text reaches the browser.
  const firms = await callApi(listFirms()).catch((error: unknown) => {
    if (error instanceof AppError && error.code === 'UNAUTHORIZED')
      return 'signed-out' as const
    throw error
  })
  if (firms === 'signed-out') return { status: 'signed-out' }
  // listFirms already refreshed the tokens for this request, so this is cached.
  const { email = '' } = await getTokens()

  return toSessionState(firms, email)
}

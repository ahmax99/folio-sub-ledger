import { callApi } from '@/features/error/lib/handleApiError'
import { mapToAppError } from '@/lib/mapToAppError'

import { type SessionState, toSessionState } from '../lib/access'

import { getSessionData } from './session.server'
import { getTokens } from './token.server'
import { listFirms } from './user.server'

const readSessionState = async (): Promise<SessionState> => {
  const session = await getSessionData()
  if (!session.refreshToken) return { status: 'signed-out' }

  const firms = await listFirms().catch((error: unknown) => {
    // The mapper turns a backend 401 into UNAUTHORIZED, the same as a failed token refresh.
    if (mapToAppError(error).code === 'UNAUTHORIZED')
      return 'signed-out' as const
    throw error
  })
  if (firms === 'signed-out') return { status: 'signed-out' }
  // listFirms already refreshed the tokens for this request, so this is cached.
  const { email = '' } = await getTokens()

  return toSessionState(firms, email)
}

// callApi maps any failure to an AppError, so no thrown text reaches the browser.
export const getSessionState = () => callApi(readSessionState())

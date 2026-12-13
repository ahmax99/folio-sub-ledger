import { createServerFn } from '@tanstack/react-start'

import { AppError } from '@shared/config'

import { type SessionState, toSessionState } from './lib/access'
import { handleLogout } from './server/auth.server'
import { getSessionData } from './server/session.server'
import { getTokens } from './server/token.server'
import { listFirms } from './server/user.server'

export const fetchSessionState = createServerFn().handler(
  async (): Promise<SessionState> => {
    const session = await getSessionData()
    if (!session.refreshToken) return { status: 'signed-out' }

    const firms = await listFirms().catch((error: unknown) => {
      if (error instanceof AppError && error.code === 'UNAUTHORIZED')
        return 'signed-out' as const
      throw error
    })
    if (firms === 'signed-out') return { status: 'signed-out' }
    // listFirms already refreshed the tokens for this request, so this is cached.
    const { email = '' } = await getTokens()

    return toSessionState(firms, email)
  }
)

export const logout = createServerFn({ method: 'POST' }).handler(handleLogout)

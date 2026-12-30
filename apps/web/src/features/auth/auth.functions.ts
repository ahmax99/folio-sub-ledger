import { createServerFn } from '@tanstack/react-start'

import { getSessionState } from './server/sessionState.server'

export const fetchSessionState = createServerFn().handler(getSessionState)

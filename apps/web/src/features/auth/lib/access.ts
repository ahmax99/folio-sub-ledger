import type { FirmList } from '@shared/config'

import { PROTECTED_ROUTES, PUBLIC_AUTH_ROUTES } from '@/lib/routes'

export type SessionState =
  | { status: 'signed-out' }
  | { status: 'no-organization' }
  | { status: 'ready'; firms: FirmList; email: string }

export const toSessionState = (firms: FirmList, email: string): SessionState =>
  firms.length > 0
    ? { status: 'ready', firms, email }
    : { status: 'no-organization' }

export const AUTHORIZED_REDIRECTS = {
  'signed-out': PUBLIC_AUTH_ROUTES.LOGIN,
  'no-organization': PROTECTED_ROUTES.ORGANIZATION_SETUP
} as const

export const SETUP_REDIRECTS = {
  'signed-out': PUBLIC_AUTH_ROUTES.LOGIN,
  ready: PROTECTED_ROUTES.FIRMS
} as const

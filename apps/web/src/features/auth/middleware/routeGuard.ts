import { createMiddleware } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

import { SESSION_COOKIE_NAME } from '@/features/auth/constants/cookie'
import { redirectResponse } from '@/lib/redirectResponse'
import {
  PROTECTED_PREFIXES,
  PUBLIC_AUTH_ROUTES,
  PUBLIC_ROUTES
} from '@/lib/routes'

const isProtectedPath = (pathname: string) =>
  PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

export const routeGuardMiddleware = createMiddleware({
  type: 'request'
}).server(({ pathname, next, handlerType }) => {
  if (handlerType !== 'router') return next()

  const isAuthenticated = !!getCookie(SESSION_COOKIE_NAME)

  if (!isAuthenticated && isProtectedPath(pathname))
    return redirectResponse(
      `${PUBLIC_AUTH_ROUTES.LOGIN}?callbackUrl=${encodeURIComponent(pathname)}`
    )

  if (isAuthenticated && pathname === PUBLIC_AUTH_ROUTES.LOGIN)
    return redirectResponse(PUBLIC_ROUTES.HOME)

  return next()
})

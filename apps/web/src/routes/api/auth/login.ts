import { createFileRoute } from '@tanstack/react-router'

import { handleLogin } from '@/features/auth/server/auth.server'
import { redirectResponse } from '@/lib/redirectResponse'
import { withRequestLogging } from '@/lib/requestLogging.server'

export const Route = createFileRoute('/api/auth/login')({
  server: {
    handlers: {
      GET: withRequestLogging(async ({ request }) => {
        const params = new URL(request.url).searchParams

        const { authUrl } = await handleLogin(
          params.get('callbackUrl') ?? undefined,
          { signUp: params.get('screen') === 'signup' }
        )

        return redirectResponse(authUrl)
      })
    }
  }
})

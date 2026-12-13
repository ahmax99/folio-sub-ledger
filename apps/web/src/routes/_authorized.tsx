import { createFileRoute, redirect } from '@tanstack/react-router'

import { AppShell } from '@/components/layout'
import { AUTHORIZED_REDIRECTS } from '@/features/auth/lib/access'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { PUBLIC_AUTH_ROUTES } from '@/lib/routes'

const AuthorizedLayout = () => {
  const { user } = Route.useRouteContext()

  return <AppShell user={user} />
}

export const Route = createFileRoute('/_authorized')({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.fetchQuery(sessionQueryOptions)
    if (session.status === 'ready') return { user: session.user }

    const to = AUTHORIZED_REDIRECTS[session.status]
    throw redirect(
      to === PUBLIC_AUTH_ROUTES.LOGIN
        ? { to, search: { callbackUrl: location.href } }
        : { to }
    )
  },
  component: AuthorizedLayout
})

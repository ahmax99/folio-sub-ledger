import { createFileRoute, useMatch } from '@tanstack/react-router'

import { AppShell } from '@/components/layout'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { catchAsyncError } from '@/features/error/utils/catchError'

const MainLayout = () => {
  const { user } = Route.useRouteContext()
  const isInvitation = useMatch({
    from: '/_main/invitations/accept',
    shouldThrow: false
  })

  return <AppShell showSignIn={!isInvitation} user={user} />
}

export const Route = createFileRoute('/_main')({
  // Public pages still render when the session lookup fails; the header
  // then shows the signed-out state.
  beforeLoad: async ({ context }) => {
    const session = await catchAsyncError(
      context.queryClient.fetchQuery(sessionQueryOptions)
    )
    const user = session.map((state) =>
      state.status === 'ready' ? state.user : null
    )

    return { user: user.unwrapOr(null) }
  },
  component: MainLayout
})

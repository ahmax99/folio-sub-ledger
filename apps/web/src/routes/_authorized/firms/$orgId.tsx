import { createFileRoute, notFound } from '@tanstack/react-router'

import { AppShell } from '@/components/layout'
import { currentMemberQueryOptions } from '@/features/organization/lib/queries'

const FirmLayout = () => {
  const { user, firms } = Route.useRouteContext()

  return <AppShell firms={firms} user={user} />
}

export const Route = createFileRoute('/_authorized/firms/$orgId')({
  // A malformed id, a foreign firm and an unknown one look the same: not found.
  beforeLoad: async ({ context, params: { orgId } }) => {
    if (!context.firms.some(({ id }) => id === orgId)) throw notFound()

    const user = await context.queryClient.fetchQuery(
      currentMemberQueryOptions(orgId)
    )

    return { user }
  },
  component: FirmLayout
})

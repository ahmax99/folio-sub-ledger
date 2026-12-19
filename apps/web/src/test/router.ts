import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRouter } from '@tanstack/react-router'

import type { FirmSummary, User } from '@shared/config'

import type { SessionState } from '@/features/auth/lib/access'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { currentMemberQueryOptions } from '@/features/organization/lib/queries'
import { testUser } from '@/test/fixtures'

import { routeTree } from '../routeTree.gen'

export const testFirm: FirmSummary = {
  id: testUser.orgId,
  name: 'Acme',
  role: 'OWNER'
}

// The session and each firm's member row are primed, so no session or member server function runs.
export const loadAt = async (
  path: string,
  {
    firms = [testFirm],
    members = [testUser]
  }: { firms?: FirmSummary[]; members?: User[] } = {}
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } }
  })
  const session: SessionState = {
    status: 'ready',
    firms,
    email: testUser.email
  }
  queryClient.setQueryData(sessionQueryOptions.queryKey, session)
  for (const member of members)
    queryClient.setQueryData(
      currentMemberQueryOptions(member.orgId).queryKey,
      member
    )
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] })
  })
  await router.load()

  return { router, queryClient }
}

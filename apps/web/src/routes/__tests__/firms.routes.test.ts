import { QueryClient } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  isNotFound
} from '@tanstack/react-router'

import type { FirmSummary } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import type { SessionState } from '@/features/auth/lib/access'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { currentMemberQueryOptions } from '@/features/organization/lib/queries'
import { testUser } from '@/test/fixtures'

import { routeTree } from '../../routeTree.gen'
import { Route as ChooserRoute } from '../_authorized/firms/index'

const firm: FirmSummary = { id: testUser.orgId, name: 'Acme', role: 'OWNER' }
const FOREIGN = '0193a000-0000-7000-8000-0000000000ee'

// The session and member are primed, so no server function runs.
const loadAt = async (path: string, firms = [firm]) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } }
  })
  const session: SessionState = {
    status: 'ready',
    firms,
    email: testUser.email
  }
  queryClient.setQueryData(sessionQueryOptions.queryKey, session)
  queryClient.setQueryData(
    currentMemberQueryOptions(testUser.orgId).queryKey,
    testUser
  )
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] })
  })
  await router.load()

  return router
}

describe('firm routes', () => {
  it('/firms with one firm redirects to that firm', () => {
    const beforeLoad = ChooserRoute.options.beforeLoad as (args: {
      context: { firms: FirmSummary[] }
    }) => void

    expect(() => beforeLoad({ context: { firms: [firm] } })).toThrow(
      expect.objectContaining({
        options: expect.objectContaining({
          to: '/firms/$orgId',
          params: { orgId: firm.id }
        })
      })
    )
  })

  it('/firms with several firms stays on the chooser', async () => {
    const router = await loadAt('/firms', [
      firm,
      { id: FOREIGN, name: 'Bolt', role: 'ANALYST' }
    ])

    expect(router.state.location.pathname).toBe('/firms')
  })

  it.each([FOREIGN, 'not-a-uuid'])(
    "/firms/%s, not one of the caller's firms, renders not-found",
    async (orgId) => {
      const router = await loadAt(`/firms/${orgId}/members`)

      const { matches } = router.state
      expect(matches.some(({ error }) => isNotFound(error))).toBe(true)
      // The firm page's loader never ran, so nothing about the firm was fetched.
      expect(matches.at(-1)?.status).not.toBe('success')
    }
  )
})

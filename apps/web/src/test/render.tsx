import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider
} from '@tanstack/react-router'

import { act, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vite-plus/test'

export const renderWithProviders = async (
  ui: React.ReactNode,
  { path = '/' }: { path?: string } = {}
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  })
  const router = createRouter({
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory({ initialEntries: [path] })
  })
  const user = userEvent.setup()
  const result = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await act(() => router.load())

  return { ...result, user, router, queryClient }
}

type TestRouter = Awaited<ReturnType<typeof renderWithProviders>>['router']

// jsdom cannot load a new document: record each reloadDocument href and let other navigations run.
export const recordDocumentLoads = (router: TestRouter) => {
  const hrefs: string[] = []
  const navigate = router.navigate.bind(router)
  vi.spyOn(router, 'navigate').mockImplementation((options) => {
    if (options.reloadDocument && options.href) {
      hrefs.push(options.href)

      return Promise.resolve()
    }

    return navigate(options)
  })

  return hrefs
}

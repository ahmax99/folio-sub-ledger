import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { OrgIdParams, PortfolioBody } from '@shared/config'

import { portfoliosQueryOptions } from '../lib/queries'
import { createPortfolio } from '../portfolios.functions'

export const useCreatePortfolio = (orgId: OrgIdParams['orgId']) => {
  const queryClient = useQueryClient()

  return useMutation({
    // Offline, fail at once: the default pauses the create and keeps the dialog locked.
    networkMode: 'always',
    mutationFn: (body: PortfolioBody) =>
      createPortfolio({ data: { ...body, orgId } }),
    // Returned, so mutateAsync resolves once the list holds the new portfolio.
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: portfoliosQueryOptions(orgId).queryKey
      })
  })
}

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { portfolioQueryOptions, portfoliosQueryOptions } from '../lib/queries'
import { renamePortfolio } from '../portfolios.functions'
import type { PortfolioRename } from '../schemas/portfolio.schema'

// The ids are variables, not hook arguments: a late answer then updates the portfolio it was sent for.
export const useRenamePortfolio = () => {
  const queryClient = useQueryClient()

  return useMutation({
    // Offline, fail at once: the default pauses the rename and keeps the dialog locked.
    networkMode: 'always',
    // The dialog shows the failure itself, where the name can be sent again.
    meta: { inlineError: true },
    mutationFn: (rename: PortfolioRename) => renamePortfolio({ data: rename }),
    onSuccess: async (outcome, { orgId, portfolioId }) => {
      if (outcome.status === 'name_taken') return

      const { queryKey } = portfolioQueryOptions(orgId, portfolioId)
      // A read that started before the rename would put the old name back.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(
        queryKey,
        outcome.status === 'renamed' ? outcome.portfolio : null
      )
      // 'all': the list is not on screen here, and must not open with the old name.
      await queryClient.invalidateQueries({
        queryKey: portfoliosQueryOptions(orgId).queryKey,
        refetchType: 'all'
      })
    }
  })
}

import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { OrgIdParams, PortfolioBody } from '@shared/config'

import { showError } from '@/features/error/lib/showError'
import { mapToAppError } from '@/lib/mapToAppError'

import { portfoliosQueryOptions } from '../lib/queries'
import { createPortfolio } from '../portfolios.functions'

export const useCreatePortfolio = (orgId: OrgIdParams['orgId']) => {
  const queryClient = useQueryClient()

  return useMutation({
    // A taken name shows on the form's name field, never as a toast.
    meta: { inlineError: true },
    mutationFn: (body: PortfolioBody) =>
      createPortfolio({ data: { ...body, orgId } }),
    // Returned, so mutateAsync resolves once the list holds the new portfolio.
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: portfoliosQueryOptions(orgId).queryKey
      }),
    onError: (error) => {
      const appError = mapToAppError(error)
      if (appError.code !== 'CONFLICT') showError(appError)
    }
  })
}

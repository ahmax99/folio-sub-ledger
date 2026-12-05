import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { PROTECTED_ROUTES } from '@/lib/routes'

import { acceptInvitation } from '../invitations.functions'

export const useAcceptInvitation = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => acceptInvitation(),
    onSuccess: async (outcome) => {
      if (outcome.status !== 'accepted') return
      // The caller now has a firm, so the cached session is stale.
      await queryClient.invalidateQueries({
        queryKey: sessionQueryOptions.queryKey
      })
      await navigate({ to: PROTECTED_ROUTES.ORGANIZATION_HOME, replace: true })
    }
  })
}

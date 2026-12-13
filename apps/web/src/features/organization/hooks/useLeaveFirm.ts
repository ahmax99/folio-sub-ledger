import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import type { OrgIdParams } from '@shared/config'
import { toast } from 'sonner'

import { deleteUser } from '@/features/account/account.functions'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { PROTECTED_ROUTES, SERVER_ROUTES } from '@/lib/routes'

// Leaves the firm. The API deletes the login with the last firm, so its answer, not the UI's count, decides the outcome.
// Every caller shows a failure next to its own button, so the global toast stays quiet.
export const useLeaveFirm = (orgId: OrgIdParams['orgId']) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useMutation({
    meta: { inlineError: true },
    mutationFn: () => deleteUser({ data: { orgId } }),
    onSuccess: async ({ accountDeleted }) => {
      // A full-document load, because Cognito's logout endpoint must clear its own cookie.
      if (accountDeleted)
        return navigate({
          href: SERVER_ROUTES.API_AUTH_LOGOUT,
          reloadDocument: true
        })

      toast.success('You left the firm')
      await queryClient.invalidateQueries({
        queryKey: sessionQueryOptions.queryKey
      })
      await navigate({ to: PROTECTED_ROUTES.FIRMS, replace: true })
    }
  })
}

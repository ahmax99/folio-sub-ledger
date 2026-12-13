import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import type { OrgIdParams } from '@shared/config'
import { toast } from 'sonner'

import { deleteUser } from '@/features/account/account.functions'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { signOut } from '@/features/auth/lib/signOut'
import { PROTECTED_ROUTES } from '@/lib/routes'

// Leaves the firm. The API deletes the login with the last firm, so its answer, not the UI's count, decides the outcome.
// Every caller shows a failure next to its own button, so the global toast stays quiet.
export const useLeaveFirm = (orgId: OrgIdParams['orgId']) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useMutation({
    meta: { inlineError: true },
    mutationFn: () => deleteUser({ data: { orgId } }),
    onSuccess: async ({ accountDeleted }) => {
      if (accountDeleted) return signOut()

      toast.success('You left the firm')
      await queryClient.invalidateQueries({
        queryKey: sessionQueryOptions.queryKey
      })
      await navigate({ to: PROTECTED_ROUTES.FIRMS, replace: true })
    }
  })
}

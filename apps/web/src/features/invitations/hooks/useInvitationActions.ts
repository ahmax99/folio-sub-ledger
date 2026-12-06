import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { CreateInvitationBody } from '@shared/config'

import { inviteMember, revokeInvitation } from '../invitations.functions'
import { invitationsQueryOptions } from '../lib/queries'

export const useInvitationActions = () => {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: invitationsQueryOptions.queryKey
    })

  const invite = useMutation({
    mutationFn: (data: CreateInvitationBody) => inviteMember({ data }),
    onSuccess: refresh
  })

  const revoke = useMutation({
    mutationFn: (id: string) => revokeInvitation({ data: { id } }),
    onSuccess: refresh
  })

  return { invite, revoke }
}

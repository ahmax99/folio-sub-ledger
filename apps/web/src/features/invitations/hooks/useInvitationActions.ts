import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { CreateInvitationBody, OrgIdParams } from '@shared/config'

import { inviteMember, revokeInvitation } from '../invitations.functions'
import { invitationsQueryOptions } from '../lib/queries'

export const useInvitationActions = (orgId: OrgIdParams['orgId']) => {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: invitationsQueryOptions(orgId).queryKey
    })

  const invite = useMutation({
    mutationFn: (data: CreateInvitationBody) =>
      inviteMember({ data: { ...data, orgId } }),
    onSuccess: refresh
  })

  const revoke = useMutation({
    mutationFn: (id: string) => revokeInvitation({ data: { orgId, id } }),
    onSuccess: refresh
  })

  return { invite, revoke }
}

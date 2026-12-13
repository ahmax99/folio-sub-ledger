import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import type { OrgIdParams, Role, UserIdParams } from '@shared/config'
import { toast } from 'sonner'

import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { PROTECTED_ROUTES } from '@/lib/routes'

import { ROLE_LABELS } from '../constants/role'
import { membersQueryOptions } from '../lib/queries'
import { changeMemberRole, removeMember } from '../organization.functions'

import { useLeaveFirm } from './useLeaveFirm'

type Target = { id: UserIdParams['id'] }

export const useMemberActions = ({
  orgId,
  currentUserId
}: {
  orgId: OrgIdParams['orgId']
  currentUserId: UserIdParams['id']
}) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // The dialog shows a refused leave inline, like any other removal.
  const leaveFirm = useLeaveFirm(orgId, { inlineError: true })

  // Success or failure, show the real state: a refused or partial change may still have moved something.
  const refresh = (id: Target['id']) =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: membersQueryOptions(orgId).queryKey
      }),
      id === currentUserId &&
        queryClient.invalidateQueries({
          queryKey: sessionQueryOptions.queryKey
        })
    ])

  const changeRole = useMutation({
    meta: { inlineError: true },
    mutationFn: ({ id, role }: Target & { role: Role }) =>
      changeMemberRole({ data: { orgId, id, role } }),
    onSuccess: async (member, { id }) => {
      toast.success(`${member.name} is now ${ROLE_LABELS[member.role]}`)
      await refresh(id)
      // Re-running the layout's beforeLoad rebuilds the caller's permissions.
      if (id === currentUserId)
        await navigate({
          to: PROTECTED_ROUTES.FIRM_MEMBERS,
          params: { orgId },
          replace: true
        })
    },
    onError: (_error, { id }) => refresh(id)
  })

  const remove = useMutation({
    meta: { inlineError: true },
    // Removing yourself is leaving, which deletes the login with the last firm.
    mutationFn: async ({ id }: Target) => {
      if (id === currentUserId) return leaveFirm.mutateAsync()
      await removeMember({ data: { orgId, id } })
    },
    onSuccess: async (_result, { id }) => {
      if (id === currentUserId) return // leaveFirm already moved on
      toast.success('Member removed')
      await refresh(id)
    },
    onError: (_error, { id }) => refresh(id)
  })

  return { changeRole, removeMember: remove }
}

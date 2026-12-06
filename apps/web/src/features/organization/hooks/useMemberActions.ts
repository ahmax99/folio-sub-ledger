import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import type { Role, UserIdParams } from '@shared/config'
import { toast } from 'sonner'

import { logout } from '@/features/auth/auth.functions'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { PROTECTED_ROUTES } from '@/lib/routes'

import { ROLE_LABELS } from '../constants/role'
import { membersQueryOptions } from '../lib/queries'
import { changeMemberRole, removeMember } from '../organization.functions'

type Target = { id: UserIdParams['id'] }

export const useMemberActions = ({
  currentUserId
}: {
  currentUserId: UserIdParams['id']
}) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Success or failure, show the real state: a refused or partial change may still have moved something.
  const refresh = (id: Target['id']) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: membersQueryOptions.queryKey }),
      id === currentUserId &&
        queryClient.invalidateQueries({
          queryKey: sessionQueryOptions.queryKey
        })
    ])

  const changeRole = useMutation({
    meta: { inlineError: true },
    mutationFn: ({ id, role }: Target & { role: Role }) =>
      changeMemberRole({ data: { id, role } }),
    onSuccess: async (member, { id }) => {
      toast.success(`${member.name} is now ${ROLE_LABELS[member.role]}`)
      await refresh(id)
      // Re-running the layout's beforeLoad rebuilds the caller's permissions.
      if (id === currentUserId)
        await navigate({
          to: PROTECTED_ROUTES.ORGANIZATION_MEMBERS,
          replace: true
        })
    },
    onError: (_error, { id }) => refresh(id)
  })

  const remove = useMutation({
    meta: { inlineError: true },
    mutationFn: async ({ id }: Target) => {
      await removeMember({ data: { id } })
      if (id !== currentUserId) return undefined
      const { logoutUrl } = await logout()

      return logoutUrl
    },
    onSuccess: async (logoutUrl, { id }) => {
      if (logoutUrl) {
        globalThis.location.assign(logoutUrl)

        return
      }
      toast.success('Member removed')
      await refresh(id)
    },
    onError: (_error, { id }) => refresh(id)
  })

  return { changeRole, removeMember: remove }
}

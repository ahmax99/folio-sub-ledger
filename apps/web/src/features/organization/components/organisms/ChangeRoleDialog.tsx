import type { MemberListItem, Role } from '@shared/config'

import { mapToAppError } from '@/features/error/lib/mapToAppError'

import { ROLE_LABELS } from '../../constants/role'
import type { useMemberActions } from '../../hooks/useMemberActions'

import { blockingText, MemberDialog } from './MemberDialog'

const withArticle = (label: string) =>
  `${/^[AEIOU]/.test(label) ? 'an' : 'a'} ${label}`

export const ChangeRoleDialog = ({
  target,
  firmName,
  isCaller,
  ownerCount,
  mutation,
  open,
  returnFocus,
  onClose
}: Readonly<{
  target: { member: MemberListItem; role: Role } | null
  firmName: string
  isCaller: boolean
  ownerCount: number
  mutation: ReturnType<typeof useMemberActions>['changeRole']
  open: boolean
  returnFocus: React.RefObject<HTMLElement | null> | null
  onClose: () => void
}>) => {
  if (!target) return null
  const { member, role } = target
  const from = ROLE_LABELS[member.role]
  const to = ROLE_LABELS[role]
  const losesOwner = member.role === 'OWNER' && role !== 'OWNER'
  // Demoting yourself from Owner locks you out of this page, so it reads as destructive.
  const selfDemotion = isCaller && losesOwner
  const ownersAfter =
    ownerCount - (losesOwner ? 1 : 0) + (role === 'OWNER' ? 1 : 0)
  const error = mutation.error && mapToAppError(mutation.error).message

  return (
    <MemberDialog
      action={{
        label: selfDemotion ? `Become ${to}` : `Make ${to}`,
        pendingLabel: 'Changing role…',
        destructive: selfDemotion,
        isPending: mutation.isPending,
        onConfirm: () =>
          mutation.mutate({ id: member.id, role }, { onSuccess: onClose })
      }}
      callout={
        error
          ? { tone: 'blocking', text: blockingText(error, firmName) }
          : undefined
      }
      description={
        selfDemotion
          ? `You become ${withArticle(to)} as soon as you confirm. You will no longer be able to change roles or remove members, and only another Owner can make you an Owner again.`
          : `${member.name} gets ${to} permissions on their next request. You can change it back at any time.`
      }
      onClose={onClose}
      open={open}
      returnFocus={returnFocus}
      rows={[
        { label: 'Current role', value: from },
        { label: 'New role', value: to },
        ...(selfDemotion
          ? [{ label: 'Owners after this change', value: ownersAfter }]
          : [])
      ]}
      title={
        selfDemotion
          ? 'Give up your Owner role?'
          : `Change ${member.name}’s role to ${to}?`
      }
    />
  )
}

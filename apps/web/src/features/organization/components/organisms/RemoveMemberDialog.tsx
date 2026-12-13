import { MEMBER_MESSAGES, type MemberListItem } from '@shared/config'

import { mapToAppError } from '@/lib/mapToAppError'

import { blockingText } from '../../constants/memberCopy'
import { ROLE_LABELS } from '../../constants/role'
import type { useMemberActions } from '../../hooks/useMemberActions'

import { MemberDialog, type MemberDialogProps } from './MemberDialog'

export const RemoveMemberDialog = ({
  member,
  isCaller,
  firmName,
  ownerCount,
  mutation,
  open,
  returnFocus,
  onClose
}: Readonly<{
  member: MemberListItem | null
  isCaller: boolean
  firmName: string
  ownerCount: number
  mutation: ReturnType<typeof useMemberActions>['removeMember']
  open: boolean
  returnFocus: React.RefObject<HTMLElement | null> | null
  onClose: () => void
}>) => {
  if (!member) return null
  const error = mutation.error && mapToAppError(mutation.error).message

  // Only leaving your last firm deletes a login, so only the caller sees this.
  // The row is already gone: say what happened instead of offering to retry.
  if (error === MEMBER_MESSAGES.partialRemoval)
    return (
      <MemberDialog
        callout={{ tone: 'pending', text: MEMBER_MESSAGES.partialRemoval }}
        description="You no longer have access to this firm’s data."
        onClose={onClose}
        open={open}
        returnFocus={returnFocus}
        rows={[
          { label: `Access to ${firmName}`, value: 'Removed' },
          { label: 'Sign-in account', value: 'Not deleted' }
        ]}
        title={`You left ${firmName}`}
      />
    )

  const role = ROLE_LABELS[member.role]
  const shared: Pick<
    MemberDialogProps,
    'callout' | 'onClose' | 'open' | 'returnFocus'
  > = {
    callout: error
      ? { tone: 'blocking', text: blockingText(error, firmName) }
      : undefined,
    onClose,
    open,
    returnFocus
  }
  const action = (label: string) => ({
    label,
    pendingLabel: 'Removing member…',
    destructive: true,
    isPending: mutation.isPending,
    onConfirm: () => mutation.mutate({ id: member.id }, { onSuccess: onClose })
  })

  return isCaller ? (
    <MemberDialog
      {...shared}
      action={action('Leave firm')}
      description="You lose access straight away. If this is your last firm, your login is deleted too and you are signed out. This can’t be undone."
      rows={[
        {
          label: 'Member',
          value: (
            <span className="flex min-w-0 gap-1">
              <span className="truncate">{member.email}</span>
              <span className="shrink-0">(you)</span>
            </span>
          )
        },
        { label: 'Role', value: role },
        {
          label: 'Owners after this change',
          value: ownerCount - (member.role === 'OWNER' ? 1 : 0)
        }
      ]}
      title={`Remove yourself from ${firmName}?`}
    />
  ) : (
    <MemberDialog
      {...shared}
      action={action('Remove member')}
      description={`${member.name} loses access on their next request. Their sign-in and any other firms they belong to are not affected. To come back, an Owner has to invite them again.`}
      rows={[
        { label: 'Member', value: member.email },
        { label: 'Role', value: role }
      ]}
      title={`Remove ${member.name} from ${firmName}?`}
    />
  )
}

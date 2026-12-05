import { MEMBER_MESSAGES, type MemberListItem } from '@shared/config'

import { mapToAppError } from '@/features/error/lib/mapToAppError'

import { ROLE_LABELS } from '../../constants/role'
import type { useMemberActions } from '../../hooks/useMemberActions'

import {
  blockingText,
  MemberDialog,
  type MemberDialogProps
} from './MemberDialog'

const PARTIAL_NOTICE =
  'We couldn’t delete their Folio sign-in account. They can still sign in, but they will only see firm setup, never your data. We’ve logged it so it can be cleaned up.'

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

  // The row is already gone: say what happened instead of offering to retry.
  if (error === MEMBER_MESSAGES.partialRemoval)
    return (
      <MemberDialog
        callout={{ tone: 'pending', text: PARTIAL_NOTICE }}
        description="They no longer have access to your firm’s data."
        onClose={onClose}
        open={open}
        returnFocus={returnFocus}
        rows={[
          { label: `Access to ${firmName}`, value: 'Removed' },
          { label: 'Sign-in account', value: 'Not deleted' }
        ]}
        title={`${member.name} was removed from ${firmName}`}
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
      action={action('Remove me and sign out')}
      description="You will be signed out and your sign-in account is deleted. This can’t be undone: to use Folio again you must sign up again."
      rows={[
        {
          label: 'Member',
          // Truncate the email, never the marker that says this row is yours.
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
      description={`${member.name} loses access on their next request. Their Folio sign-in account is deleted, and this can’t be undone: to come back they must sign up again.`}
      rows={[
        { label: 'Member', value: member.email },
        { label: 'Role', value: role },
        { label: 'Sign-in account', value: 'Deleted' }
      ]}
      title={`Remove ${member.name} from ${firmName}?`}
    />
  )
}

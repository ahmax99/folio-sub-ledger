import { type RefObject, useState } from 'react'

import { useAbility } from '@casl/react'
import type { MemberListItem, Role } from '@shared/config'

import type { AppAbility } from '@/lib/casl'

import { useMemberActions } from '../../hooks/useMemberActions'

import { ChangeRoleDialog } from './ChangeRoleDialog'
import { MemberActions } from './MemberActions'
import { MemberList } from './MemberList'
import { RemoveMemberDialog } from './RemoveMemberDialog'

type Dialog = {
  member: MemberListItem
  trigger: RefObject<HTMLElement | null>
} & ({ kind: 'role'; role: Role } | { kind: 'remove' })

interface MemberListProps {
  members: MemberListItem[]
  currentUserId: string
  firmName: string
}

const OwnerMemberList = ({
  members,
  currentUserId,
  firmName
}: Readonly<MemberListProps>) => {
  const { changeRole, removeMember } = useMemberActions({ currentUserId })
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [open, setOpen] = useState(false)
  const ownerCount = members.filter(({ role }) => role === 'OWNER').length
  const show = (next: Dialog) => {
    setDialog(next)
    setOpen(true)
  }
  const close = () => setOpen(false)
  const roleTarget = dialog?.kind === 'role' ? dialog : null
  const removeTarget = dialog?.kind === 'remove' ? dialog.member : null

  return (
    <>
      <MemberList
        currentUserId={currentUserId}
        members={members}
        renderActions={(member) => (
          <MemberActions
            isCaller={member.id === currentUserId}
            member={member}
            onChangeRole={(role, trigger) => {
              changeRole.reset()
              show({ kind: 'role', member, role, trigger })
            }}
            onRemove={(trigger) => {
              removeMember.reset()
              show({ kind: 'remove', member, trigger })
            }}
          />
        )}
      />
      <ChangeRoleDialog
        firmName={firmName}
        isCaller={roleTarget?.member.id === currentUserId}
        mutation={changeRole}
        onClose={close}
        open={open && !!roleTarget}
        ownerCount={ownerCount}
        returnFocus={dialog?.trigger ?? null}
        target={roleTarget}
      />
      <RemoveMemberDialog
        firmName={firmName}
        isCaller={removeTarget?.id === currentUserId}
        member={removeTarget}
        mutation={removeMember}
        onClose={close}
        open={open && !!removeTarget}
        ownerCount={ownerCount}
        returnFocus={dialog?.trigger ?? null}
      />
    </>
  )
}

export const ManagedMemberList = (props: Readonly<MemberListProps>) =>
  useAbility<AppAbility>().can('manage', 'User') ? (
    <OwnerMemberList {...props} />
  ) : (
    <MemberList currentUserId={props.currentUserId} members={props.members} />
  )

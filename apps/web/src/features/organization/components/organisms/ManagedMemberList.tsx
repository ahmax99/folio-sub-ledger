import { useState } from 'react'

import { useAbility } from '@casl/react'
import type { MemberListItem, Role } from '@shared/config'

import type { AppAbility } from '@/lib/casl'

import { useMemberActions } from '../../hooks/useMemberActions'

import { ChangeRoleDialog } from './ChangeRoleDialog'
import { MemberActions } from './MemberActions'
import { MemberList } from './MemberList'
import { RemoveMemberDialog } from './RemoveMemberDialog'

interface MemberListProps {
  members: MemberListItem[]
  currentUserId: string
  firmName: string
}

// The dialogs live here, not in the row, so a notice survives its row leaving the list.
const OwnerMemberList = ({
  members,
  currentUserId,
  firmName
}: Readonly<MemberListProps>) => {
  const { changeRole, removeMember } = useMemberActions({ currentUserId })
  const [roleTarget, setRoleTarget] = useState<{
    member: MemberListItem
    role: Role
  } | null>(null)
  const [removeTarget, setRemoveTarget] = useState<MemberListItem | null>(null)
  // Targets outlive the open flag so a closing dialog keeps its content and Base UI can return focus.
  const [openDialog, setOpenDialog] = useState<'role' | 'remove' | null>(null)
  const [returnFocus, setReturnFocus] =
    useState<React.RefObject<HTMLElement | null> | null>(null)
  const ownerCount = members.filter(({ role }) => role === 'OWNER').length
  const close = () => setOpenDialog(null)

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
              setReturnFocus(trigger)
              setRoleTarget({ member, role })
              setOpenDialog('role')
            }}
            onRemove={(trigger) => {
              removeMember.reset()
              setReturnFocus(trigger)
              setRemoveTarget(member)
              setOpenDialog('remove')
            }}
          />
        )}
      />
      <ChangeRoleDialog
        firmName={firmName}
        isCaller={roleTarget?.member.id === currentUserId}
        mutation={changeRole}
        onClose={close}
        open={openDialog === 'role'}
        ownerCount={ownerCount}
        returnFocus={returnFocus}
        target={roleTarget}
      />
      <RemoveMemberDialog
        firmName={firmName}
        isCaller={removeTarget?.id === currentUserId}
        member={removeTarget}
        mutation={removeMember}
        onClose={close}
        open={openDialog === 'remove'}
        ownerCount={ownerCount}
        returnFocus={returnFocus}
      />
    </>
  )
}

// Row actions render only for callers who can manage users (Owners); the API enforces the same rule.
export const ManagedMemberList = (props: Readonly<MemberListProps>) =>
  useAbility<AppAbility>().can('manage', 'User') ? (
    <OwnerMemberList {...props} />
  ) : (
    <MemberList currentUserId={props.currentUserId} members={props.members} />
  )

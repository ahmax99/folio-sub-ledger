import { useRef } from 'react'

import type { MemberListItem, Role } from '@shared/config'
import { EllipsisIcon, UserMinusIcon } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/molecules'

import { ROLE_LABELS } from '../../constants/role'

const ROLES = Object.keys(ROLE_LABELS) as Role[]

export const MemberActions = ({
  member,
  isCaller,
  onChangeRole,
  onRemove
}: Readonly<{
  member: MemberListItem
  isCaller: boolean
  onChangeRole: (
    role: Role,
    trigger: React.RefObject<HTMLElement | null>
  ) => void
  onRemove: (trigger: React.RefObject<HTMLElement | null>) => void
}>) => {
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={triggerRef}
        render={
          <Button
            aria-label={`Actions for ${member.name}`}
            size="icon-sm"
            variant="ghost"
          />
        }
      >
        <EllipsisIcon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup
          onValueChange={(role: Role) => {
            // Picking the current role is a no-op; any other role asks for confirmation first.
            if (role !== member.role) onChangeRole(role, triggerRef)
          }}
          value={member.role}
        >
          <DropdownMenuLabel>Change role</DropdownMenuLabel>
          {/* Close on pick: a menu left open behind the dialog blocks the page after Cancel. */}
          {ROLES.map((role) => (
            <DropdownMenuRadioItem closeOnClick key={role} value={role}>
              {ROLE_LABELS[role]}
              {role === member.role && (
                <span className="text-muted-foreground ml-auto text-xs">
                  Current
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => onRemove(triggerRef)}
          variant="destructive"
        >
          <UserMinusIcon />
          {isCaller ? 'Remove me from firm…' : 'Remove from firm…'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

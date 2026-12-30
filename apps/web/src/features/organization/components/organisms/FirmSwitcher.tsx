import { useNavigate } from '@tanstack/react-router'

import type { FirmList, User } from '@shared/config'
import { ChevronsUpDown } from 'lucide-react'

import { Badge, Button } from '@/components/atoms'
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
import { PROTECTED_ROUTES } from '@/lib/routes'

import { ROLE_LABELS } from '../../constants/role'
import { useFirmSwitch } from '../../hooks/useFirmSwitch'

// The header's firm name and role; a menu of the caller's firms when there is more than one.
export const FirmSwitcher = ({
  firms,
  user
}: Readonly<{ firms: FirmList; user: User }>) => {
  const navigate = useNavigate()
  const switchFirm = useFirmSwitch(user.orgId)
  if (firms.length < 2) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={`Switch firm, current: ${user.organization.name}`}
            className="min-w-0 shrink"
            disabled={switchFirm.isPending}
            size="sm"
            variant="ghost"
          />
        }
      >
        <span className="min-w-0 truncate text-sm font-medium max-sm:max-w-32 sm:max-w-56">
          {user.organization.name}
        </span>
        <Badge className="shrink-0 max-sm:hidden" variant="secondary">
          {ROLE_LABELS[user.role]}
        </Badge>
        <ChevronsUpDown aria-hidden className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-sm:w-[calc(100vw-2rem)] sm:w-72"
        collisionPadding={16}
      >
        <DropdownMenuRadioGroup
          onValueChange={(orgId: string) => {
            if (orgId !== user.orgId) switchFirm.mutate(orgId)
          }}
          value={user.orgId}
        >
          <DropdownMenuLabel>Your firms</DropdownMenuLabel>
          {firms.map((firm) => (
            // The check (first child) and the badge stay on the name's first line when it wraps.
            <DropdownMenuRadioItem
              className="h-auto min-h-8 items-start *:first:h-5"
              closeOnClick
              key={firm.id}
              value={firm.id}
            >
              <span className="min-w-0 flex-1 wrap-anywhere">{firm.name}</span>
              <Badge className="-my-px shrink-0" variant="secondary">
                {ROLE_LABELS[firm.role]}
              </Badge>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => void navigate({ to: PROTECTED_ROUTES.FIRMS })}
        >
          See all firms
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

import type { FirmList as Firms, FirmSummary } from '@shared/config'
import { ChevronRight } from 'lucide-react'

import { Badge, Button, Skeleton } from '@/components/atoms'
import { Avatar, AvatarFallback } from '@/components/molecules'

import { ROLE_LABELS } from '../../constants/role'
import { getInitials } from '../../utils/initials'

interface FirmListProps {
  firms: Firms
  onChoose: (firm: FirmSummary) => void
  disabled?: boolean
}

export const FirmList = ({
  firms,
  onChoose,
  disabled = false
}: Readonly<FirmListProps>) => (
  <ul
    aria-label="Your firms"
    className="flex flex-col gap-2"
    data-slot="firm-list"
  >
    {firms.map((firm) => (
      <li key={firm.id}>
        <Button
          className="h-auto w-full justify-start gap-3 px-4 py-3"
          disabled={disabled}
          onClick={() => onChoose(firm)}
          variant="outline"
        >
          <Avatar>
            <AvatarFallback>{getInitials(firm.name)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1 truncate text-left text-sm font-medium">
            {firm.name}
          </span>
          <Badge className="shrink-0" variant="secondary">
            {ROLE_LABELS[firm.role]}
          </Badge>
          <ChevronRight aria-hidden className="text-muted-foreground size-4" />
        </Button>
      </li>
    ))}
  </ul>
)

export const FirmListSkeleton = () => (
  <div aria-busy="true" className="flex flex-col gap-2">
    <Skeleton className="mb-2 h-8 w-48" />
    {['firm-1', 'firm-2', 'firm-3'].map((id) => (
      <Skeleton className="h-14 w-full rounded-xl" key={id} />
    ))}
  </div>
)

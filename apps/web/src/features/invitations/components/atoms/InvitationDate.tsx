import { cn } from '@/utils/mergeClass'

import { formatInvitationDate } from '../../utils/formatInvitationDate'

export const InvitationDate = ({
  iso,
  className
}: Readonly<{ iso: string; className?: string }>) => (
  <time
    className={cn('font-mono whitespace-nowrap tabular-nums', className)}
    data-slot="invitation-date"
    dateTime={iso}
  >
    {formatInvitationDate(iso)}
  </time>
)

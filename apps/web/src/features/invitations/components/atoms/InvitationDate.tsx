import { formatDate } from '@/utils/formatDate'
import { cn } from '@/utils/mergeClass'

export const InvitationDate = ({
  iso,
  className
}: Readonly<{ iso: string; className?: string }>) => (
  <time
    className={cn('font-mono whitespace-nowrap tabular-nums', className)}
    data-slot="invitation-date"
    dateTime={iso}
  >
    {formatDate(iso)}
  </time>
)

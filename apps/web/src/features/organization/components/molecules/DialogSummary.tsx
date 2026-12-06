import { ClockIcon, TriangleAlertIcon } from 'lucide-react'

import { cn } from '@/utils/mergeClass'

export const DialogSummary = ({
  rows
}: Readonly<{ rows: { label: string; value: React.ReactNode }[] }>) => (
  <dl
    className="bg-muted flex min-w-0 flex-col gap-1 rounded-md px-3 py-2"
    data-slot="dialog-summary"
  >
    {rows.map(({ label, value }) => (
      <div className="flex justify-between gap-4 text-sm" key={label}>
        <dt className="text-muted-foreground shrink-0">{label}</dt>
        <dd className="min-w-0 truncate font-medium tabular-nums">{value}</dd>
      </div>
    ))}
  </dl>
)

const CALLOUT_TONES = {
  blocking: {
    role: 'alert',
    Icon: TriangleAlertIcon,
    className: 'bg-destructive/10 text-destructive'
  },
  pending: {
    role: 'status',
    Icon: ClockIcon,
    className: 'bg-status-pending-surface text-status-pending'
  }
} as const

export const DialogCallout = ({
  tone,
  children
}: Readonly<{
  tone: keyof typeof CALLOUT_TONES
  children: React.ReactNode
}>) => {
  const { role, Icon, className } = CALLOUT_TONES[tone]

  return (
    <div
      className={cn('flex gap-2 rounded-md p-3 text-sm', className)}
      data-slot="dialog-callout"
      role={role}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <p>{children}</p>
    </div>
  )
}

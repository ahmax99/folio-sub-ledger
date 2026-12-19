import { cn } from '@/utils/mergeClass'

const Empty = ({ className, ...props }: React.ComponentProps<'div'>) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed px-6 py-12 text-center',
        className
      )}
      data-slot="empty"
      {...props}
    />
  )
}

const EmptyHeader = ({ className, ...props }: React.ComponentProps<'div'>) => {
  return (
    <div
      className={cn('flex flex-col items-center gap-2', className)}
      data-slot="empty-header"
      {...props}
    />
  )
}

// An h2, not shadcn's div, so the empty state shows up in heading navigation.
const EmptyTitle = ({ className, ...props }: React.ComponentProps<'h2'>) => {
  return (
    <h2
      className={cn('font-medium text-xl', className)}
      data-slot="empty-title"
      {...props}
    />
  )
}

const EmptyDescription = ({
  className,
  ...props
}: React.ComponentProps<'p'>) => {
  return (
    <p
      className={cn(
        'max-w-sm text-balance text-muted-foreground text-sm',
        className
      )}
      data-slot="empty-description"
      {...props}
    />
  )
}

const EmptyContent = ({ className, ...props }: React.ComponentProps<'div'>) => {
  return (
    <div
      className={cn('flex items-center gap-2', className)}
      data-slot="empty-content"
      {...props}
    />
  )
}

export { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle }

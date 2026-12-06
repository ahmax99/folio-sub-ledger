import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/utils/mergeClass'

const alertVariants = cva(
  'relative grid w-full grid-cols-[auto_1fr] items-start gap-x-3 gap-y-0.5 rounded-lg border px-4 py-3 text-sm [&>svg]:size-4 [&>svg]:translate-y-0.5',
  {
    variants: {
      variant: {
        default: 'bg-card text-foreground',
        destructive:
          'border-destructive/30 bg-destructive/10 text-destructive *:data-[slot=alert-description]:text-destructive/90 [&>svg]:text-current'
      }
    },
    defaultVariants: { variant: 'default' }
  }
)

// Pass role="status" for a confirmation and role="alert" for an error.
const Alert = ({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) => (
  <div
    className={cn(alertVariants({ variant }), className)}
    data-slot="alert"
    {...props}
  />
)

const AlertTitle = ({ className, ...props }: React.ComponentProps<'p'>) => (
  <p
    className={cn('col-start-2 font-medium', className)}
    data-slot="alert-title"
    {...props}
  />
)

const AlertDescription = ({
  className,
  ...props
}: React.ComponentProps<'p'>) => (
  <p
    className={cn('col-start-2 text-muted-foreground', className)}
    data-slot="alert-description"
    {...props}
  />
)

export { Alert, AlertDescription, AlertTitle, alertVariants }

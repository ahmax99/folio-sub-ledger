import { Loader2Icon } from 'lucide-react'

import { cn } from '@/utils/mergeClass'

const Spinner = ({
  className,
  ...props
}: Readonly<React.ComponentProps<'svg'>>) => {
  return (
    <Loader2Icon
      aria-label="Loading"
      className={cn('size-4 animate-spin', className)}
      {...props}
    />
  )
}

export { Spinner }

import { cn } from '@/utils/mergeClass'

const TITLE_CLASS = {
  h1: 'text-3xl font-semibold',
  h2: 'text-xl font-medium'
} as const

// focusable: lets code move focus here, e.g. after the item a keyboard user was on is removed.
export const SectionHeading = ({
  as: Heading = 'h2',
  id,
  title,
  description,
  focusable = false
}: Readonly<{
  as?: keyof typeof TITLE_CLASS
  id?: string
  title: React.ReactNode
  description?: React.ReactNode
  focusable?: boolean
}>) => (
  <div className="flex flex-col gap-1" data-slot="section-heading">
    <Heading
      className={cn(TITLE_CLASS[Heading], focusable && 'outline-none')}
      id={id}
      tabIndex={focusable ? -1 : undefined}
    >
      {title}
    </Heading>
    {description && (
      <p className="text-muted-foreground text-sm">{description}</p>
    )}
  </div>
)

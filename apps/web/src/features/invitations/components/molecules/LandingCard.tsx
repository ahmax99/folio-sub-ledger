import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/molecules'

// focusTitle: the card replaced another after an action, so screen readers must hear it.
export const LandingCard = ({
  title,
  description,
  children,
  actions,
  focusTitle = false
}: Readonly<{
  title: string
  description?: React.ReactNode
  children?: React.ReactNode
  actions: React.ReactNode
  focusTitle?: boolean | undefined
}>) => (
  <div
    className="flex justify-center px-4 pt-6 sm:pt-24"
    data-slot="landing-card"
  >
    <Card className="w-full max-w-md shadow-2xs">
      <CardHeader>
        <CardTitle
          aria-level={1}
          className="text-xl font-medium outline-none"
          ref={focusTitle ? (title) => title?.focus() : undefined}
          role="heading"
          tabIndex={focusTitle ? -1 : undefined}
        >
          {title}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      {children && <CardContent>{children}</CardContent>}
      <CardFooter className="flex flex-col gap-2 [&>*]:w-full">
        {actions}
      </CardFooter>
    </Card>
  </div>
)

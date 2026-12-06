import { Card, CardContent } from '@/components/molecules'

// A destructive card stacks its action under the text on small screens.
const CARD_CLASS = {
  default: 'flex flex-row items-center justify-between',
  destructive:
    'border-destructive sm:flex-row sm:items-center sm:justify-between'
} as const

export const SettingsCard = ({
  title,
  description,
  action,
  variant = 'default'
}: Readonly<{
  title: string
  description: string
  action: React.ReactNode
  variant?: keyof typeof CARD_CLASS
}>) => (
  <Card className={CARD_CLASS[variant]}>
    <CardContent>
      <h3 className="text-lg font-medium">{title}</h3>
      <p>{description}</p>
    </CardContent>
    <CardContent>{action}</CardContent>
  </Card>
)

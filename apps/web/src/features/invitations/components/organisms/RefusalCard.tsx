import { buttonVariants } from '@/components/atoms/Button.variants'
import { PUBLIC_ROUTES } from '@/lib/routes'

import { ACCEPT_REFUSAL_TITLES } from '../../constants/invitationCopy'
import type { AcceptOutcome } from '../../schemas/invitation.schema'
import { LandingCard } from '../molecules/LandingCard'

export type Refusal = Extract<AcceptOutcome, { status: 'refused' }>

export const RefusalCard = ({
  refusal,
  focusTitle
}: Readonly<{ refusal: Refusal; focusTitle?: boolean }>) => (
  <LandingCard
    actions={
      refusal.code === 'FORBIDDEN' ? (
        <a
          className={buttonVariants({ variant: 'outline' })}
          href="/api/auth/logout"
        >
          Log out and switch account
        </a>
      ) : (
        <a
          className={buttonVariants({ variant: 'outline' })}
          href={PUBLIC_ROUTES.HOME}
        >
          Go to Folio
        </a>
      )
    }
    description={refusal.message}
    focusTitle={focusTitle}
    title={ACCEPT_REFUSAL_TITLES[refusal.code]}
  />
)

import {
  INVITATION_MESSAGES,
  type InvitationLanding as Landing
} from '@shared/config'

import { Button } from '@/components/atoms'
import { buttonVariants } from '@/components/atoms/Button.variants'
import { LoadingSwap } from '@/components/molecules'
import type { SessionState } from '@/features/auth/lib/access'
import { PUBLIC_ROUTES } from '@/lib/routes'

import { useAcceptInvitation } from '../../hooks/useAcceptInvitation'
import { InvitationDetails } from '../molecules/InvitationDetails'
import { LandingCard } from '../molecules/LandingCard'

import { RefusalCard } from './RefusalCard'

const SIGN_IN_HREF = `/api/auth/login?${new URLSearchParams({
  callbackUrl: PUBLIC_ROUTES.INVITATION_ACCEPT
})}`
const SIGN_UP_HREF = `${SIGN_IN_HREF}&screen=signup`

export const InvitationLanding = ({
  landing,
  session
}: Readonly<{ landing: Landing | null; session: SessionState }>) => {
  const accept = useAcceptInvitation()

  if (accept.data?.status === 'refused')
    return <RefusalCard focusTitle refusal={accept.data} />
  // One screen for unknown, expired, used, revoked and malformed links: no firm name.
  if (!landing)
    return (
      <RefusalCard
        refusal={{
          status: 'refused',
          code: 'NOT_FOUND',
          message: INVITATION_MESSAGES.notFound
        }}
      />
    )

  const title = `Join ${landing.organizationName} on Folio`

  if (session.status === 'signed-out')
    return (
      <LandingCard
        actions={
          <>
            <a className={buttonVariants()} href={SIGN_IN_HREF}>
              Sign in to accept
            </a>
            <a
              className={buttonVariants({ variant: 'outline' })}
              href={SIGN_UP_HREF}
            >
              Create an account
            </a>
          </>
        }
        title={title}
      >
        <div className="flex flex-col gap-4">
          <InvitationDetails landing={landing} />
          <p className="text-muted-foreground text-xs">
            If you weren&apos;t expecting this, ignore it. No account is created
            unless you sign in and accept.
          </p>
        </div>
      </LandingCard>
    )

  return (
    <LandingCard
      actions={
        <Button
          className="w-full"
          disabled={accept.isPending}
          onClick={() => accept.mutate()}
        >
          <LoadingSwap isLoading={accept.isPending}>
            Join {landing.organizationName}
          </LoadingSwap>
        </Button>
      }
      description={
        session.status === 'ready' && (
          <>
            Signed in as{' '}
            <strong className="text-foreground">{session.user.email}</strong>
          </>
        )
      }
      title={title}
    >
      <InvitationDetails landing={landing} />
    </LandingCard>
  )
}

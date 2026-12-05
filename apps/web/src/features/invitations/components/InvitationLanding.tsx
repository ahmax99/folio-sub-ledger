import type { InvitationLanding as Landing } from '@shared/config'

import { Button } from '@/components/atoms'
import { buttonVariants } from '@/components/atoms/Button.variants'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  LoadingSwap
} from '@/components/molecules'
import type { SessionState } from '@/features/auth/lib/access'
import { ROLE_LABELS } from '@/features/organization/constants/role'
import { PUBLIC_ROUTES } from '@/lib/routes'

import { useAcceptInvitation } from '../hooks/useAcceptInvitation'
import type { AcceptOutcome } from '../schemas/invitation.schema'
import { formatInvitationDate } from '../utils/formatInvitationDate'

type Refusal = Extract<AcceptOutcome, { status: 'refused' }>

const SIGN_IN_HREF = `/api/auth/login?${new URLSearchParams({
  callbackUrl: PUBLIC_ROUTES.INVITATION_ACCEPT
})}`
const SIGN_UP_HREF = `${SIGN_IN_HREF}&screen=signup`

const REFUSAL_TITLES: Record<Refusal['code'], string> = {
  NOT_FOUND: "This invitation can't be used",
  FORBIDDEN: "You can't accept this invitation with this account",
  CONFLICT: "You're already a member"
}

const UNAVAILABLE =
  'This invitation is not valid. Ask the firm to send a new one.'

const LandingCard = ({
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
  focusTitle?: boolean
}>) => (
  <div className="flex justify-center px-4 pt-6 sm:pt-24">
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

const InvitationDetails = ({ landing }: Readonly<{ landing: Landing }>) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
    <dt className="text-muted-foreground">Firm</dt>
    <dd className="min-w-0 break-words">{landing.organizationName}</dd>
    <dt className="text-muted-foreground">Role</dt>
    <dd>{ROLE_LABELS[landing.role]}</dd>
    <dt className="text-muted-foreground">Expires</dt>
    <dd className="font-mono">{formatInvitationDate(landing.expiresAt)}</dd>
  </dl>
)

// focusTitle: the refusal replaced the card after an action, so screen readers must hear it.
const RefusalCard = ({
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
    title={REFUSAL_TITLES[refusal.code]}
  />
)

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
        refusal={{ status: 'refused', code: 'NOT_FOUND', message: UNAVAILABLE }}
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

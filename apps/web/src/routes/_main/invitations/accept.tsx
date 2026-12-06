import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { InvitationLanding } from '@/features/invitations/components/organisms/InvitationLanding'
import { loadInvitationLanding } from '@/features/invitations/lib/landing'
import { invitationLandingQueryOptions } from '@/features/invitations/lib/queries'
import { generatePageMetadata } from '@/features/metadata/utils/generatePageMetadata'

const InvitationAcceptPage = () => {
  const { data: landing } = useSuspenseQuery(invitationLandingQueryOptions)
  const { data: session } = useSuspenseQuery(sessionQueryOptions)

  return <InvitationLanding landing={landing} session={session} />
}

export const Route = createFileRoute('/_main/invitations/accept')({
  // The token is in the URL fragment, which only the browser can read.
  ssr: false,
  // Rerun on a hash-only change too, so a new #token still leaves the address.
  shouldReload: true,
  loader: ({ context, location }) =>
    loadInvitationLanding({
      hash: location.hash,
      queryClient: context.queryClient
    }),
  head: () => {
    const metadata = generatePageMetadata({
      title: 'Invitation',
      description: 'Join your firm on Folio'
    })

    return {
      ...metadata,
      meta: [...metadata.meta, { name: 'referrer', content: 'no-referrer' }]
    }
  },
  component: InvitationAcceptPage
})

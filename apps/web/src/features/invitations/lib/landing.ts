import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'

import { PUBLIC_ROUTES } from '@/lib/routes'

import { openInvitation } from '../invitations.functions'

import { invitationLandingQueryOptions } from './queries'

/**
 * The emailed link carries the token in the fragment, which only the browser sees.
 * Hand it to the BFF (which keeps it in an HttpOnly cookie), then drop it from the address.
 */
export const loadInvitationLanding = async ({
  hash,
  queryClient
}: {
  hash: string
  queryClient: QueryClient
}) => {
  if (hash) {
    const landing = await openInvitation({ data: { token: hash } })
    queryClient.setQueryData(invitationLandingQueryOptions.queryKey, landing)
    throw redirect({ to: PUBLIC_ROUTES.INVITATION_ACCEPT, replace: true })
  }
  await queryClient.ensureQueryData(invitationLandingQueryOptions)
}

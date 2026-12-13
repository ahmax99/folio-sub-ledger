import { useSuspenseQuery } from '@tanstack/react-query'

import { SectionHeading } from '@/components/molecules'

import { invitationsQueryOptions } from '../../lib/queries'
import { InvitationTable } from '../molecules/InvitationTable'

import { InvitationRow } from './InvitationRow'
import { RevokeInvitation } from './RevokeInvitation'

const HEADING_ID = 'pending-heading'

export const PendingInvitationList = ({
  orgId
}: Readonly<{ orgId: string }>) => {
  const { data: invitations } = useSuspenseQuery(invitationsQueryOptions(orgId))

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-4">
      <SectionHeading
        description={
          invitations.length > 0 ? (
            <>
              <span className="text-foreground font-mono">
                {invitations.length}
              </span>{' '}
              pending
            </>
          ) : undefined
        }
        focusable
        id={HEADING_ID}
        title="Pending invitations"
      />
      {invitations.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No pending invitations. Invitations you send appear here until
          they&apos;re accepted.
        </p>
      ) : (
        <InvitationTable>
          {invitations.map((invitation) => (
            <InvitationRow
              actions={
                <RevokeInvitation
                  invitation={invitation}
                  orgId={orgId}
                  // The revoked row is gone, so keep keyboard users anchored on the list.
                  onRevoked={() => document.getElementById(HEADING_ID)?.focus()}
                />
              }
              invitation={invitation}
              key={invitation.id}
            />
          ))}
        </InvitationTable>
      )}
    </section>
  )
}

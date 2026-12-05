import { useSuspenseQuery } from '@tanstack/react-query'

import { Can } from '@casl/react'

import { invitationsQueryOptions } from '../lib/queries'

import { InviteMemberForm } from './InviteMemberForm'
import { PendingInvitationList } from './PendingInvitationList'

const OwnerInvitations = () => {
  const { data } = useSuspenseQuery(invitationsQueryOptions)

  return (
    <>
      <InviteMemberForm />
      <PendingInvitationList invitations={data} />
    </>
  )
}

// Only an Owner manages members; everyone else sees the plain member list.
export const MemberInvitations = () => (
  <Can I="manage" a="User">
    <OwnerInvitations />
  </Can>
)

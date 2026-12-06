import { Can } from '@casl/react'

import { InviteMemberForm } from './InviteMemberForm'
import { PendingInvitationList } from './PendingInvitationList'

export const MemberInvitations = () => (
  <Can I="manage" a="User">
    <InviteMemberForm />
    <PendingInvitationList />
  </Can>
)

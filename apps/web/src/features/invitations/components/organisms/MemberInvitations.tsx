import { Can } from '@casl/react'

import { InviteMemberForm } from './InviteMemberForm'
import { PendingInvitationList } from './PendingInvitationList'

export const MemberInvitations = ({ orgId }: Readonly<{ orgId: string }>) => (
  <Can I="manage" a="User">
    <InviteMemberForm orgId={orgId} />
    <PendingInvitationList orgId={orgId} />
  </Can>
)

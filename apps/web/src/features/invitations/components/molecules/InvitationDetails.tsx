import type { InvitationLanding } from '@shared/config'

import { ROLE_LABELS } from '@/features/organization/constants/role'

import { InvitationDate } from '../atoms/InvitationDate'

export const InvitationDetails = ({
  landing
}: Readonly<{ landing: InvitationLanding }>) => (
  <dl
    className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm"
    data-slot="invitation-details"
  >
    <dt className="text-muted-foreground">Firm</dt>
    <dd className="min-w-0 break-words">{landing.organizationName}</dd>
    <dt className="text-muted-foreground">Role</dt>
    <dd>{ROLE_LABELS[landing.role]}</dd>
    <dt className="text-muted-foreground">Expires</dt>
    <dd>
      <InvitationDate iso={landing.expiresAt} />
    </dd>
  </dl>
)

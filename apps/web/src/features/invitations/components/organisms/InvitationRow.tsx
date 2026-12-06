import type { InvitationListItem } from '@shared/config'

import { Badge } from '@/components/atoms'
import { TableCell, TableRow } from '@/components/molecules'
import { MemberEmail } from '@/features/organization/components/molecules/MemberEmail'
import { ROLE_LABELS } from '@/features/organization/constants/role'

import { InvitationDate } from '../atoms/InvitationDate'

export const InvitationRow = ({
  invitation,
  actions
}: Readonly<{ invitation: InvitationListItem; actions: React.ReactNode }>) => (
  <TableRow>
    <TableCell className="max-sm:py-2">
      <span className="flex min-w-0 flex-col">
        <MemberEmail
          className="text-foreground block text-sm"
          email={invitation.email}
        />
        <span className="text-muted-foreground text-xs sm:hidden">
          {ROLE_LABELS[invitation.role]} · expires{' '}
          <InvitationDate iso={invitation.expiresAt} />
        </span>
      </span>
    </TableCell>
    <TableCell className="hidden sm:table-cell">
      <Badge className="h-5" variant="secondary">
        {ROLE_LABELS[invitation.role]}
      </Badge>
    </TableCell>
    <TableCell className="hidden text-right text-sm sm:table-cell">
      <InvitationDate iso={invitation.createdAt} />
    </TableCell>
    <TableCell className="hidden text-right text-sm sm:table-cell">
      <InvitationDate iso={invitation.expiresAt} />
    </TableCell>
    <TableCell className="text-right">{actions}</TableCell>
  </TableRow>
)

import { useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'

import type { InvitationListItem } from '@shared/config'

import { Badge, Button } from '@/components/atoms'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  LoadingSwap,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/molecules'
import { MemberEmail } from '@/features/organization/components/molecules/MemberEmail'
import { ROLE_LABELS } from '@/features/organization/constants/role'

import { useInvitationActions } from '../../hooks/useInvitationActions'
import { invitationsQueryOptions } from '../../lib/queries'
import { formatInvitationDate } from '../../utils/formatInvitationDate'

const HEADING_ID = 'pending-heading'

const InvitationDate = ({ iso }: Readonly<{ iso: string }>) => (
  <time className="font-mono whitespace-nowrap tabular-nums" dateTime={iso}>
    {formatInvitationDate(iso)}
  </time>
)

const RevokeInvitation = ({
  invitation
}: Readonly<{ invitation: InvitationListItem }>) => {
  const { revoke } = useInvitationActions()
  const [open, setOpen] = useState(false)

  const confirm = () =>
    revoke.mutate(invitation.id, {
      onSuccess: () => {
        setOpen(false)
        // The row is gone, so keep keyboard users anchored on the list.
        document.getElementById(HEADING_ID)?.focus()
      }
    })

  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger
        render={
          <Button
            aria-label={`Revoke invitation for ${invitation.email}`}
            size="xs"
            variant="ghost"
          />
        }
      >
        Revoke
      </AlertDialogTrigger>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xl">
            Revoke this invitation?
          </AlertDialogTitle>
          <AlertDialogDescription>
            <strong className="text-foreground">{invitation.email}</strong> can
            no longer use their link. You can invite them again later.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus disabled={revoke.isPending}>
            Cancel
          </AlertDialogCancel>
          <Button
            disabled={revoke.isPending}
            onClick={confirm}
            variant="destructive"
          >
            <LoadingSwap isLoading={revoke.isPending}>
              Revoke invitation
            </LoadingSwap>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export const PendingInvitationList = () => {
  const { data: invitations } = useSuspenseQuery(invitationsQueryOptions)

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2
          className="text-xl font-medium outline-none"
          id={HEADING_ID}
          tabIndex={-1}
        >
          Pending invitations
        </h2>
        {invitations.length > 0 && (
          <p className="text-muted-foreground text-sm">
            <span className="text-foreground font-mono">
              {invitations.length}
            </span>{' '}
            pending
          </p>
        )}
      </div>
      {invitations.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No pending invitations. Invitations you send appear here until
          they&apos;re accepted.
        </p>
      ) : (
        <div className="bg-card overflow-hidden rounded-lg border">
          <Table className="table-fixed">
            <TableHeader className="bg-muted [&_th]:text-muted-foreground">
              <TableRow>
                <TableHead scope="col">
                  <span className="hidden sm:inline">Email</span>
                  <span className="sm:hidden">Invitation</span>
                </TableHead>
                <TableHead className="hidden w-28 sm:table-cell" scope="col">
                  Role
                </TableHead>
                <TableHead
                  className="hidden w-28 text-right sm:table-cell"
                  scope="col"
                >
                  Sent
                </TableHead>
                <TableHead
                  className="hidden w-28 text-right sm:table-cell"
                  scope="col"
                >
                  Expires
                </TableHead>
                <TableHead className="w-24" scope="col">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invitation) => (
                <TableRow key={invitation.id}>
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
                  <TableCell className="text-right">
                    <RevokeInvitation invitation={invitation} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  )
}

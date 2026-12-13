import { useState } from 'react'

import type { InvitationListItem } from '@shared/config'

import { Button } from '@/components/atoms'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  LoadingSwap
} from '@/components/molecules'

import { useInvitationActions } from '../../hooks/useInvitationActions'

export const RevokeInvitation = ({
  invitation,
  orgId,
  onRevoked
}: Readonly<{
  invitation: InvitationListItem
  orgId: string
  onRevoked: () => void
}>) => {
  const { revoke } = useInvitationActions(orgId)
  const [open, setOpen] = useState(false)

  const confirm = () =>
    revoke.mutate(invitation.id, {
      onSuccess: () => {
        setOpen(false)
        onRevoked()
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

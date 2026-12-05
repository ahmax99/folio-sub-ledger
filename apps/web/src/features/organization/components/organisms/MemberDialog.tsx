import { useRef } from 'react'

import { MEMBER_MESSAGES } from '@shared/config'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  LoadingSwap
} from '@/components/molecules'

import { DialogCallout, DialogSummary } from '../molecules/DialogSummary'

// The API's last-Owner message is generic; the board's copy names the firm.
export const blockingText = (message: string, firmName: string) =>
  message === MEMBER_MESSAGES.lastOwner
    ? `${firmName} must keep at least one Owner. Make another member an Owner first.`
    : message

export interface MemberDialogProps {
  open: boolean
  onClose: () => void
  title: string
  description: string
  rows: React.ComponentProps<typeof DialogSummary>['rows']
  // The menu item that opened the dialog is gone by then; its row trigger is the place to return to.
  // A ref, not an element: Base UI remounts the trigger button each time its menu opens.
  returnFocus: React.RefObject<HTMLElement | null> | null
  callout?: { tone: 'blocking' | 'pending'; text: string }
  // Without an action, the dialog only offers Close (the partial-removal notice).
  action?: {
    label: string
    pendingLabel: string
    destructive: boolean
    isPending: boolean
    onConfirm: () => void
  }
}

// Shared frame for the change-role and remove dialogs: summary, callout, Cancel first in focus.
export const MemberDialog = ({
  open,
  onClose,
  title,
  description,
  rows,
  callout,
  action,
  returnFocus
}: Readonly<MemberDialogProps>) => {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const isPending = action?.isPending ?? false

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next && !isPending) onClose()
      }}
      open={open}
    >
      <AlertDialogContent
        className="bg-popover max-w-[calc(100%-2rem)] data-[size=default]:max-w-[calc(100%-2rem)] sm:max-w-md data-[size=default]:sm:max-w-md"
        finalFocus={() => returnFocus?.current ?? true}
        initialFocus={cancelRef}
      >
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="text-xl text-balance">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <DialogSummary rows={rows} />
        {callout && (
          <DialogCallout tone={callout.tone}>{callout.text}</DialogCallout>
        )}
        <span aria-live="polite" className="sr-only">
          {isPending ? action?.pendingLabel : ''}
        </span>
        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={isPending}
            ref={cancelRef}
            variant={action ? 'outline' : 'default'}
          >
            {action ? 'Cancel' : 'Close'}
          </AlertDialogCancel>
          {action && (
            <AlertDialogAction
              aria-busy={isPending}
              disabled={isPending}
              // A plain disabled button drops focus to <body>, outside the open dialog.
              focusableWhenDisabled
              onClick={action.onConfirm}
              variant={action.destructive ? 'destructive' : 'default'}
            >
              {/* The swap keeps the label's width while the spinner shows. */}
              {isPending ? (
                <LoadingSwap isLoading>{action.label}</LoadingSwap>
              ) : (
                action.label
              )}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

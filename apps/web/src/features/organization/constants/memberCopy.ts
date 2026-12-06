import { MEMBER_MESSAGES } from '@shared/config'

export const PARTIAL_REMOVAL_NOTICE =
  'We couldn’t delete their Folio sign-in account. They can still sign in, but they will only see firm setup, never your data. We’ve logged it so it can be cleaned up.'

// The API's last-Owner message is generic; the dialog's copy names the firm.
export const blockingText = (message: string, firmName: string) =>
  message === MEMBER_MESSAGES.lastOwner
    ? `${firmName} must keep at least one Owner. Make another member an Owner first.`
    : message

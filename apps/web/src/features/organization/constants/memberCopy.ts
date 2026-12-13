import { MEMBER_MESSAGES } from '@shared/config'

// The API's last-Owner message is generic; the dialog's copy names the firm.
export const blockingText = (message: string, firmName: string) =>
  message === MEMBER_MESSAGES.lastOwner
    ? `${firmName} must keep at least one Owner. Make another member an Owner first.`
    : message

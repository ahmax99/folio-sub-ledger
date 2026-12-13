// Shared so the web app can tell these refusals apart from a generic failure.
export const MEMBER_MESSAGES = {
  lastOwner:
    'A firm needs at least one Owner. Make another member an Owner first.',
  partialRemoval:
    'You left the firm, but your sign-in account could not be deleted. Contact support to finish deleting it.',
  firmRequired: 'Choose a firm to continue.',
  firmNotFound: 'Firm not found',
  alreadySetUp:
    'You already belong to several firms. Choose one from your firms.'
} as const

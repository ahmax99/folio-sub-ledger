// Shared so the web app can tell these refusals apart from a generic failure.
export const MEMBER_MESSAGES = {
  lastOwner:
    'A firm needs at least one Owner. Make another member an Owner first.',
  partialRemoval:
    'The member was removed from the firm, but their sign-in account could not be deleted. Contact support to finish removing it.'
} as const

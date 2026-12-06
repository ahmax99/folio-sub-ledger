export const INVITATION_MESSAGES = {
  // One message for every invalid-token outcome, so a caller learns nothing about why.
  notFound: 'This invitation is not valid. Ask the firm to send a new one.',
  unverified: 'Verify your email address before accepting this invitation',
  emailMismatch:
    'This invitation was sent to a different email address. Sign in with that address.',
  alreadyMember: 'You are already a member of this firm'
} as const

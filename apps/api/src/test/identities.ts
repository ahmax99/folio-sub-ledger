export const identities = {
  'test-token': {
    sub: 'test-sub',
    email: 'test@example.com',
    email_verified: true,
    name: 'Test User'
  },
  'other-token': {
    sub: 'other-sub',
    email: 'other@example.com',
    email_verified: true,
    name: 'Other User'
  },
  'analyst-token': {
    sub: 'analyst-sub',
    email: 'analyst@example.com',
    email_verified: true,
    name: 'Analyst User'
  },
  'reviewer-token': {
    sub: 'reviewer-sub',
    email: 'reviewer@example.com',
    email_verified: true,
    name: 'Reviewer User'
  },
  'invitee-token': {
    sub: 'invitee-sub',
    email: 'invitee@example.com',
    email_verified: true,
    name: 'Invitee User'
  },
  'unverified-token': {
    sub: 'unverified-sub',
    email: 'unverified@example.com',
    email_verified: false,
    name: 'Unverified User'
  },
  // A federated identity whose provider sent no email_verified claim.
  'unclaimed-token': {
    sub: 'unclaimed-sub',
    email: 'unclaimed@example.com',
    name: 'Unclaimed User'
  }
}

export type Token = keyof typeof identities

// Validly signed tokens with odd claims; never seeded, only sent to authPlugin.
export const malformedIdentities = {
  'emailless-token': {
    sub: 'emailless-sub',
    email_verified: true,
    name: 'No Email'
  },
  'nameless-token': {
    sub: 'nameless-sub',
    email: 'nameless@example.com',
    email_verified: true
  }
}

export type MalformedToken = keyof typeof malformedIdentities

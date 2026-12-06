import { z } from 'zod'

// The Cognito ID-token claims the API reads; others (iss, aud, token_use…) pass through unread.
export const AuthModel = {
  idTokenClaims: z.object({
    sub: z.string().min(1),
    email: z.string().min(1),
    // Only the boolean true counts: a missing or string claim is unverified.
    email_verified: z.boolean().default(false).catch(false),
    // A missing or non-string name falls back to the email in authPlugin.
    name: z.string().optional().catch(undefined)
  })
}

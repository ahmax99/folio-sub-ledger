import {
  CognitoIdentityProviderClient,
  type ServiceInputTypes,
  type ServiceOutputTypes
} from '@aws-sdk/client-cognito-identity-provider'

import { env } from '@/config/env.js'

export const cognitoClient = new CognitoIdentityProviderClient({
  region: env.AWS_REGION
})

// Looked up per call, not destructured, so a test stub on the client is seen.
export const sendWithTimeout = <
  Input extends ServiceInputTypes,
  Output extends ServiceOutputTypes
>(
  command: Parameters<typeof cognitoClient.send<Input, Output>>[0],
  ms: number
) => {
  const abortSignal = AbortSignal.timeout(ms)

  // The race also covers waits the signal can't reach, such as resolving AWS credentials.
  return Promise.race([
    cognitoClient.send(command, { abortSignal }),
    new Promise<never>((_, reject) =>
      abortSignal.addEventListener('abort', () => reject(abortSignal.reason), {
        once: true
      })
    )
  ])
}

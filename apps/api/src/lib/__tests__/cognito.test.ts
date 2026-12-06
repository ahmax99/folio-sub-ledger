import { AdminDeleteUserCommand } from '@aws-sdk/client-cognito-identity-provider'
import { describe, expect, it, vi } from 'vite-plus/test'

import { cognitoClient, sendWithTimeout } from '@/lib/cognito.js'

// vi.mocked only reads the mock's calls; send is never invoked unbound.
// oxlint-disable-next-line typescript/unbound-method
const send = vi.mocked(cognitoClient.send)

const command = new AdminDeleteUserCommand({
  UserPoolId: 'pool',
  Username: 'sub'
})

describe('sendWithTimeout', () => {
  it('rejects after the timeout when send never settles', async () => {
    send.mockImplementationOnce(() => new Promise(() => {}))
    const startedAt = Date.now()

    await expect(sendWithTimeout(command, 20)).rejects.toBeDefined()

    expect(Date.now() - startedAt).toBeLessThan(1000)
  })

  it("resolves with send's output when it answers in time", async () => {
    const output = { $metadata: {} }
    send.mockImplementationOnce(() => Promise.resolve(output))

    await expect(sendWithTimeout(command, 1000)).resolves.toBe(output)
  })

  it('passes the command and an abort signal to send', async () => {
    await sendWithTimeout(command, 1000)

    expect(send).toHaveBeenCalledWith(command, {
      abortSignal: expect.any(AbortSignal)
    })
  })

  it("rejects with send's error when send rejects first", async () => {
    const error = new Error('boom')
    send.mockImplementationOnce(() => Promise.reject(error))

    await expect(sendWithTimeout(command, 1000)).rejects.toBe(error)
  })
})

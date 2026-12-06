import { createHash } from 'node:crypto'

import { INVITATION_MESSAGES } from '@shared/config'
import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it } from 'vite-plus/test'

import {
  createInvitationToken,
  parseInvitationToken
} from '@/modules/invitations/invitation.token.js'

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex')

describe('invitation token', () => {
  it('creates a token whose secret is 43 base64url chars and whose hash is the sha256 of the secret', () => {
    const orgId = uuidv7()
    const { token, tokenHash } = createInvitationToken(orgId)
    const [prefix, secret] = token.split('.')

    expect(prefix).toBe(orgId)
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(tokenHash).toBe(sha256(secret!))
  })

  it('creates a different secret every time', () => {
    const orgId = uuidv7()

    expect(createInvitationToken(orgId).token).not.toBe(
      createInvitationToken(orgId).token
    )
  })

  it('parses its own token back to the org id and hash', () => {
    const orgId = uuidv7()
    const { token, tokenHash } = createInvitationToken(orgId)

    expect(parseInvitationToken(token)._unsafeUnwrap()).toEqual({
      orgId,
      tokenHash
    })
  })

  it.each([
    ['no dot', 'abc'],
    ['two dots', `${uuidv7()}.a.b`],
    ['a non-uuid org id', `not-a-uuid.${'a'.repeat(43)}`],
    ['a short secret', `${uuidv7()}.${'a'.repeat(42)}`],
    ['a secret with other characters', `${uuidv7()}.${'+'.repeat(43)}`]
  ])(
    'rejects a token with %s as NOT_FOUND with the same message',
    (_, token) => {
      const error = parseInvitationToken(token)._unsafeUnwrapErr()

      expect(error).toMatchObject({
        code: 'NOT_FOUND',
        message: INVITATION_MESSAGES.notFound
      })
    }
  )
})

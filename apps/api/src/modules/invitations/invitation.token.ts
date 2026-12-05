import { createHash, getRandomValues, timingSafeEqual } from 'node:crypto'

import { err, ok } from 'neverthrow'
import { z } from 'zod'

import { AppError } from '@/error/lib/AppError.js'

// Every invalid-token outcome returns this, so a caller learns nothing about why.
export const INVITATION_NOT_FOUND =
  'This invitation is not valid. Ask the firm to send a new one.'

const SECRET = /^[A-Za-z0-9_-]{43}$/

const hash = (secret: string) =>
  createHash('sha256').update(secret).digest('hex')

// The firm id travels in the token so acceptance can bind RLS to that one firm.
export const createInvitationToken = (orgId: string) => {
  const secret = Buffer.from(getRandomValues(new Uint8Array(32))).toString(
    'base64url'
  )
  return { token: `${orgId}.${secret}`, tokenHash: hash(secret) }
}

export const parseInvitationToken = (token: string) => {
  const [orgId, secret, ...rest] = token.split('.')
  return rest.length === 0 &&
    orgId !== undefined &&
    z.uuid().safeParse(orgId).success &&
    secret !== undefined &&
    SECRET.test(secret)
    ? ok({ orgId, tokenHash: hash(secret) })
    : err(new AppError('NOT_FOUND', INVITATION_NOT_FOUND))
}

export const hashesMatch = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

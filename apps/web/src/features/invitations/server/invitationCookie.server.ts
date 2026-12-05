import type { SessionOptions } from 'iron-session'

import { env } from '@/config/env.server'
import { openSession } from '@/features/auth/server/session.server'

import { INVITATION_COOKIE_OPTIONS } from '../constants/cookie'

interface InvitationCookie {
  token?: string
}

const INVITATION_CONFIG = {
  password: env.SESSION_SECRET,
  cookieName: 'auth_invitation',
  cookieOptions: INVITATION_COOKIE_OPTIONS
} satisfies SessionOptions

// Holds the token across sign-in and sign-up, so it never rides in a URL.
const openInvitationCookie = () =>
  openSession<InvitationCookie>(INVITATION_CONFIG)

export const saveInvitationToken = async (token: string) => {
  const cookie = await openInvitationCookie()
  cookie.token = token
  await cookie.save()
}

export const readInvitationToken = async () =>
  (await openInvitationCookie()).token

export const clearInvitationToken = async () =>
  (await openInvitationCookie()).destroy()

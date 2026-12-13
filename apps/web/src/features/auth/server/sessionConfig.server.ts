import type { SessionOptions } from 'iron-session'

import { env } from '@/config/env.server'

import {
  PKCE_COOKIE_NAME,
  PKCE_COOKIE_OPTIONS,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS
} from '../constants/cookie'

export const SESSION_CONFIG = {
  password: env.SESSION_SECRET,
  cookieName: SESSION_COOKIE_NAME,
  cookieOptions: SESSION_COOKIE_OPTIONS
} satisfies SessionOptions

export const PKCE_CONFIG = {
  password: env.SESSION_SECRET,
  cookieName: PKCE_COOKIE_NAME,
  cookieOptions: PKCE_COOKIE_OPTIONS
} satisfies SessionOptions

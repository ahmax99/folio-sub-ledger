import { getCookie, getCookies, setCookie } from '@tanstack/react-start/server'

import {
  type CookieJar,
  getIronSession,
  type SessionOptions
} from 'iron-session'

import type { PKCEData, SessionData } from '../schemas/auth.schema'

import { PKCE_CONFIG, SESSION_CONFIG } from './sessionConfig.server'

const requestCookieJar: CookieJar = {
  read: (name) => getCookie(name),
  write: (name, value, options) =>
    setCookie(name, value, options as Parameters<typeof setCookie>[2]),
  names: () => Object.keys(getCookies())
}

export const openSession = <T extends object>(config: SessionOptions) =>
  getIronSession<T>(requestCookieJar, config)

// One encrypted cookie: read its data, merge-and-save, or clear it.
export const cookieSession = <T extends object>(config: SessionOptions) => ({
  // iron-session's save/destroy are non-enumerable, so the spread holds only the cookie's data.
  get: async (): Promise<Partial<T>> => ({
    ...(await openSession<T>(config))
  }),
  set: async (data: T) => {
    const session = await openSession<T>(config)
    Object.assign(session, data)
    await session.save()
  },
  destroy: async () => (await openSession<T>(config)).destroy()
})

export const {
  get: getSessionData,
  set: setSessionData,
  destroy: destroySession
} = cookieSession<SessionData>(SESSION_CONFIG)

export const {
  get: getPKCEData,
  set: setPKCEData,
  destroy: destroyPKCESession
} = cookieSession<PKCEData>(PKCE_CONFIG)

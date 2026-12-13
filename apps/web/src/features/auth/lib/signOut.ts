import { logout } from '../auth.functions'

// A full-document redirect, because Cognito's logout endpoint must clear its cookie too.
export const signOut = async () => {
  const { logoutUrl } = await logout()
  globalThis.location.assign(logoutUrl)
}

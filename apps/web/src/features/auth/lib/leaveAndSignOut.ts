import { logout } from '../auth.functions'

// Ends the session after the caller removes their own access: a full-document
// redirect, because Cognito's logout endpoint must clear its cookie too.
export const leaveAndSignOut = async (leave: () => Promise<unknown>) => {
  await leave()
  const { logoutUrl } = await logout()
  globalThis.location.assign(logoutUrl)
}

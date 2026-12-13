import { Outlet } from '@tanstack/react-router'

import type { FirmList, User } from '@shared/config'

import { getUserPermissions } from '@/features/auth/lib/permission'
import { AbilityProvider } from '@/features/auth/providers/PermissionProvider'
import { ErrorScreenProvider } from '@/features/error/providers/ErrorScreenProvider'

import { PageHeader } from './PageHeader'

interface AppShellProps {
  // The caller's member row in the firm the page belongs to; null outside a firm.
  user: User | null
  firms?: FirmList
  signedIn?: boolean
  showSignIn?: boolean
  children?: React.ReactNode
}

// The frame every layout route renders: error screen, header, and the caller's permissions around the page.
export const AppShell = ({
  user,
  firms,
  signedIn,
  showSignIn = true,
  children
}: Readonly<AppShellProps>) => (
  <>
    <ErrorScreenProvider />
    <PageHeader
      firms={firms}
      showSignIn={showSignIn}
      signedIn={signedIn ?? user !== null}
      user={user}
    />
    <AbilityProvider rules={getUserPermissions(user ?? undefined).rules}>
      {children ?? <Outlet />}
    </AbilityProvider>
  </>
)

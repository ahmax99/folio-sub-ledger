import { Outlet } from '@tanstack/react-router'

import type { User } from '@shared/config'

import { getUserPermissions } from '@/features/auth/lib/permission'
import { AbilityProvider } from '@/features/auth/providers/PermissionProvider'
import { ErrorScreenProvider } from '@/features/error/providers/ErrorScreenProvider'

import { PageHeader } from './PageHeader'

interface AppShellProps {
  user: User | null
  // Off on pages whose own sign-in action must keep its callback.
  showSignIn?: boolean
}

// The frame every layout route renders: error screen, header, and the caller's permissions around the page.
export const AppShell = ({
  user,
  showSignIn = true
}: Readonly<AppShellProps>) => (
  <>
    <ErrorScreenProvider />
    <PageHeader showSignIn={showSignIn} user={user} />
    <AbilityProvider rules={getUserPermissions(user ?? undefined).rules}>
      <Outlet />
    </AbilityProvider>
  </>
)

import { Link } from '@tanstack/react-router'

import type { FirmList, User } from '@shared/config'
import { User as UserIcon } from 'lucide-react'

import { LogoutButton } from '@/features/auth/components/atoms/LogoutButton'
import { FirmSwitcher } from '@/features/organization/components/organisms/FirmSwitcher'
import { ROLE_LABELS } from '@/features/organization/constants/role'
import {
  PROTECTED_ROUTES,
  PUBLIC_AUTH_ROUTES,
  PUBLIC_ROUTES
} from '@/lib/routes'

import { Badge } from '../atoms/Badge'
import { ButtonLink } from '../atoms/ButtonLink'
import { Logo } from '../molecules/Logo'

interface PageHeaderProps {
  user: User | null
  // The caller's firms; with more than one the firm name opens a switcher.
  firms?: FirmList
  signedIn: boolean
  // Off on pages whose own sign-in action must keep its callback.
  showSignIn?: boolean
}

const PageHeader = ({
  user,
  firms = [],
  signedIn,
  showSignIn = true
}: Readonly<PageHeaderProps>) => {
  const navItems = [{ name: 'Contact', href: PUBLIC_ROUTES.CONTACT_US }]

  return (
    <header className="px-4 md:px-6">
      <nav aria-label="Site" className="flex h-16 justify-between gap-4">
        <div className="flex gap-2">
          <div className="flex items-center gap-6">
            <Link to={PUBLIC_ROUTES.HOME}>
              <Logo />
            </Link>

            <nav aria-label="Main" className="hidden gap-6 md:flex">
              {navItems.map((item) => (
                <Link
                  className="hover:text-primary"
                  to={item.href}
                  key={item.name}
                >
                  {item.name}
                </Link>
              ))}
            </nav>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          {user ? (
            <>
              {firms.length > 1 ? (
                <FirmSwitcher firms={firms} user={user} />
              ) : (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 truncate text-sm font-medium sm:max-w-56">
                    {user.organization.name}
                  </span>
                  <Badge className="shrink-0" variant="secondary">
                    {ROLE_LABELS[user.role]}
                  </Badge>
                </div>
              )}
              <ButtonLink
                aria-label="Go to Account"
                className="shrink-0"
                params={{ orgId: user.orgId }}
                to={PROTECTED_ROUTES.FIRM_ACCOUNT}
              >
                <UserIcon className="size-4 sm:hidden" />
                <span className="hidden sm:inline">Go to Account</span>
              </ButtonLink>
              <LogoutButton />
            </>
          ) : signedIn ? (
            <>
              <ButtonLink to={PROTECTED_ROUTES.FIRMS} variant="outline">
                Your firms
              </ButtonLink>
              <LogoutButton />
            </>
          ) : (
            showSignIn && (
              <ButtonLink to={PUBLIC_AUTH_ROUTES.LOGIN}>Sign In</ButtonLink>
            )
          )}
        </div>
      </nav>
    </header>
  )
}

export { PageHeader }

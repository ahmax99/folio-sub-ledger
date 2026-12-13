import { createFileRoute, redirect } from '@tanstack/react-router'

import { LoginError } from '@/features/auth/components/molecules/LoginError'
import { AuthModel } from '@/features/auth/schemas/auth.schema'
import { generatePageMetadata } from '@/features/metadata/utils/generatePageMetadata'
import { loginHref } from '@/lib/routes'

const LoginErrorPage = () => {
  const { callbackUrl, error } = Route.useSearch()

  return <LoginError error={error ?? ''} retryHref={loginHref(callbackUrl)} />
}

export const Route = createFileRoute('/auth/login')({
  validateSearch: AuthModel.loginSearch,
  // Without an error, hand straight over to the BFF login route; with one,
  // stop and show it, so a failure that repeats cannot loop through Cognito.
  beforeLoad: ({ search }) => {
    if (search.error) return

    throw redirect({
      href: loginHref(search.callbackUrl),
      reloadDocument: true
    })
  },
  head: () =>
    generatePageMetadata({
      title: 'Sign in',
      description: 'Sign in to Folio'
    }),
  component: LoginErrorPage
})

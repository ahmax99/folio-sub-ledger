import { createFileRoute, redirect } from '@tanstack/react-router'

import { AppShell, PageTemplate, RouteError } from '@/components/layout'
import { generatePageMetadata } from '@/features/metadata/utils/generatePageMetadata'
import { FirmListSkeleton } from '@/features/organization/components/molecules/FirmList'
import { FirmChooser } from '@/features/organization/components/organisms/FirmChooser'
import { PROTECTED_ROUTES } from '@/lib/routes'

const FirmsPage = () => {
  const { firms } = Route.useRouteContext()

  return (
    <AppShell signedIn user={null}>
      <PageTemplate>
        <FirmChooser firms={firms} />
      </PageTemplate>
    </AppShell>
  )
}

export const Route = createFileRoute('/_authorized/firms/')({
  beforeLoad: ({ context }) => {
    const [only, ...others] = context.firms
    if (only && others.length === 0)
      throw redirect({
        to: PROTECTED_ROUTES.FIRM_HOME,
        params: { orgId: only.id },
        replace: true
      })
  },
  head: () =>
    generatePageMetadata({
      title: 'Choose a firm',
      description: 'Pick the firm you want to work in'
    }),
  pendingComponent: () => (
    <PageTemplate>
      <FirmListSkeleton />
    </PageTemplate>
  ),
  errorComponent: (props) => (
    <PageTemplate>
      <RouteError
        {...props}
        description="Check your connection, then try again. Your firms and their data are safe."
        fill="parent"
        retry
        title="We couldn't load your firms"
      />
    </PageTemplate>
  ),
  component: FirmsPage
})

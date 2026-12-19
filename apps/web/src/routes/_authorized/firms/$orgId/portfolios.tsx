import { createFileRoute, notFound } from '@tanstack/react-router'

import { PageTemplate, RouteError } from '@/components/layout'
import { getUserPermissions } from '@/features/auth/lib/permission'
import { generatePageMetadata } from '@/features/metadata/utils/generatePageMetadata'
import { PortfolioList } from '@/features/portfolios/components/organisms/PortfolioList'
import { PortfolioListSkeleton } from '@/features/portfolios/components/organisms/PortfolioListSkeleton'
import { portfoliosQueryOptions } from '@/features/portfolios/lib/queries'
import { PROTECTED_ROUTES } from '@/lib/routes'

// Every state of the page keeps the way back to this firm's home.
const PortfoliosFrame = ({
  children
}: Readonly<{ children: React.ReactNode }>) => {
  const { orgId } = Route.useParams()

  return (
    <PageTemplate
      back={{
        to: PROTECTED_ROUTES.FIRM_HOME,
        params: { orgId },
        label: 'Back to Firm'
      }}
      maxWidth="wide"
    >
      {children}
    </PageTemplate>
  )
}

const PortfoliosPage = () => {
  const { orgId } = Route.useParams()

  return (
    <PortfoliosFrame>
      <PortfolioList key={orgId} orgId={orgId} />
    </PortfoliosFrame>
  )
}

export const Route = createFileRoute('/_authorized/firms/$orgId/portfolios')({
  // A Reviewer has no Portfolio ability: they see the same not-found as an unknown firm, before any fetch.
  beforeLoad: ({ context }) => {
    if (!getUserPermissions(context.user).can('read', 'Portfolio'))
      throw notFound()
  },
  loader: ({ context, params: { orgId } }) =>
    context.queryClient.ensureQueryData(portfoliosQueryOptions(orgId)),
  head: () =>
    generatePageMetadata({
      title: 'Portfolios',
      description: "Your firm's client portfolios"
    }),
  pendingComponent: () => (
    <PortfoliosFrame>
      <PortfolioListSkeleton />
    </PortfoliosFrame>
  ),
  errorComponent: (props) => (
    <PortfoliosFrame>
      <RouteError
        {...props}
        description="Check your connection and try again. If it keeps happening, sign out and back in."
        fill="parent"
        retry
        title="We couldn't load your firm's portfolios"
      />
    </PortfoliosFrame>
  ),
  component: PortfoliosPage
})

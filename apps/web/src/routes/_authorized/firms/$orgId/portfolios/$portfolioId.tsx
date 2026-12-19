import { createFileRoute, notFound } from '@tanstack/react-router'

import { PortfolioModel } from '@shared/config'

import { PageTemplate, RouteError, SignedInNotFound } from '@/components/layout'
import { generatePageMetadata } from '@/features/metadata/utils/generatePageMetadata'
import { PortfolioDetailSkeleton } from '@/features/portfolios/components/molecules/PortfolioDetailSkeleton'
import { PortfolioDetail } from '@/features/portfolios/components/organisms/PortfolioDetail'
import { PORTFOLIO_COPY } from '@/features/portfolios/constants/portfolioCopy'
import { portfolioQueryOptions } from '@/features/portfolios/lib/queries'
import { PROTECTED_ROUTES } from '@/lib/routes'

// Every state of the page keeps the way back to this firm's portfolios.
const PortfolioFrame = ({
  children
}: Readonly<{ children: React.ReactNode }>) => {
  const { orgId } = Route.useParams()

  return (
    <PageTemplate
      back={{
        to: PROTECTED_ROUTES.FIRM_PORTFOLIOS,
        params: { orgId },
        label: PORTFOLIO_COPY.back
      }}
      maxWidth="wide"
    >
      {children}
    </PageTemplate>
  )
}

const PortfolioPage = () => {
  const { orgId, portfolioId } = Route.useParams()
  const { user } = Route.useRouteContext()

  return (
    <PortfolioFrame>
      {/* Keyed, so one client's open form never carries over to the next. */}
      <PortfolioDetail
        firmName={user.organization.name}
        key={portfolioId}
        orgId={orgId}
        portfolioId={portfolioId}
      />
    </PortfolioFrame>
  )
}

export const Route = createFileRoute(
  '/_authorized/firms/$orgId/portfolios/$portfolioId'
)({
  // A malformed id, another firm's and an unknown one look the same: not found.
  loader: async ({ context, params: { orgId, portfolioId } }) => {
    if (
      !PortfolioModel.portfolioIdParams.safeParse({ id: portfolioId }).success
    )
      throw notFound()

    const portfolio = await context.queryClient.ensureQueryData(
      portfolioQueryOptions(orgId, portfolioId)
    )
    if (!portfolio) throw notFound()
  },
  // The client's name stays out of the title: it can be a person's name.
  head: () =>
    generatePageMetadata({
      title: 'Portfolio',
      description: "One client's portfolio"
    }),
  pendingComponent: () => (
    <PortfolioFrame>
      <PortfolioDetailSkeleton />
    </PortfolioFrame>
  ),
  errorComponent: (props) => (
    <PortfolioFrame>
      <RouteError
        {...props}
        description="Check your connection and try again. If it keeps happening, sign out and back in."
        fill="parent"
        retry
        title="We couldn't load this portfolio"
      />
    </PortfolioFrame>
  ),
  // Without it, this route's errorComponent catches the not-found a failed rename throws.
  notFoundComponent: SignedInNotFound,
  component: PortfolioPage
})

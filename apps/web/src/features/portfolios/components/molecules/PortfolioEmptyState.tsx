import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle
} from '@/components/molecules'

import { PORTFOLIO_COPY } from '../../constants/portfolioCopy'

export const PortfolioEmptyState = ({
  action
}: Readonly<{ action?: React.ReactNode }>) => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>{PORTFOLIO_COPY.emptyTitle}</EmptyTitle>
      <EmptyDescription>{PORTFOLIO_COPY.emptyBody}</EmptyDescription>
    </EmptyHeader>
    {action && <EmptyContent>{action}</EmptyContent>}
  </Empty>
)

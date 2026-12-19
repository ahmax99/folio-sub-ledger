import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle
} from '@/components/molecules'

import { noSourcesBody, PORTFOLIO_COPY } from '../../constants/portfolioCopy'

export const NoSourcesState = ({
  portfolioName
}: Readonly<{ portfolioName: string }>) => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>{PORTFOLIO_COPY.noSourcesTitle}</EmptyTitle>
      <EmptyDescription className="wrap-anywhere">
        {noSourcesBody(portfolioName)}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
)

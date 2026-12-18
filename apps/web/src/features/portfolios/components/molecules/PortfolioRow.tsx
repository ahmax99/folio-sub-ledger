import type { Portfolio } from '@shared/config'

import { TableCell, TableRow } from '@/components/molecules'
import { formatDate } from '@/utils/formatDate'

export const PortfolioRow = ({
  portfolio
}: Readonly<{ portfolio: Portfolio }>) => (
  <TableRow>
    <TableCell className="truncate font-medium">{portfolio.name}</TableCell>
    <TableCell className="text-right">
      <time
        className="font-mono whitespace-nowrap tabular-nums"
        dateTime={portfolio.createdAt}
      >
        {formatDate(portfolio.createdAt)}
      </time>
    </TableCell>
  </TableRow>
)

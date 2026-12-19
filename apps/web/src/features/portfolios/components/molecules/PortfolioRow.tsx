import { Link } from '@tanstack/react-router'

import type { Portfolio } from '@shared/config'
import { ChevronRight } from 'lucide-react'

import { TableCell, TableRow } from '@/components/molecules'
import { PROTECTED_ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/formatDate'

export const PortfolioRow = ({
  orgId,
  portfolio
}: Readonly<{ orgId: string; portfolio: Portfolio }>) => (
  <TableRow className="group hover:bg-muted">
    <TableCell className="relative py-2.5 font-medium break-words">
      {/* Its ::after covers the row: this cell plus the w-35 Created column. Safari can't anchor it to the <tr>. */}
      <Link
        className="focus-visible:after:ring-ring outline-hidden group-hover:underline after:absolute after:inset-y-0 after:-right-35 after:left-0 group-last:after:rounded-b-lg focus-visible:after:ring-2 focus-visible:after:ring-inset"
        params={{ orgId, portfolioId: portfolio.id }}
        to={PROTECTED_ROUTES.FIRM_PORTFOLIO}
      >
        {portfolio.name}
      </Link>
    </TableCell>
    <TableCell className="pl-0 text-right">
      <div className="flex items-center justify-end gap-3">
        <time
          className="font-mono whitespace-nowrap tabular-nums"
          dateTime={portfolio.createdAt}
        >
          {formatDate(portfolio.createdAt)}
        </time>
        <ChevronRight
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0"
        />
      </div>
    </TableCell>
  </TableRow>
)

import { Skeleton } from '@/components/atoms/Skeleton'
import { TableCell, TableRow } from '@/components/molecules'

import { PortfolioTable } from '../molecules/PortfolioTable'

const PLACEHOLDER_ROWS = ['w-40', 'w-32', 'w-48', 'w-28']

export const PortfolioListSkeleton = () => (
  <section
    aria-busy="true"
    aria-label="Loading portfolios"
    className="flex flex-col gap-4"
  >
    <div aria-hidden="true" className="flex flex-col gap-1">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-5 w-24" />
    </div>
    <PortfolioTable>
      {PLACEHOLDER_ROWS.map((width) => (
        <TableRow key={width}>
          <TableCell>
            <Skeleton className={`h-4 ${width}`} />
          </TableCell>
          <TableCell className="pr-10 pl-0">
            <Skeleton className="ml-auto h-4 w-20" />
          </TableCell>
        </TableRow>
      ))}
    </PortfolioTable>
  </section>
)

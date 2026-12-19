import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/molecules'

export const PortfolioTable = ({
  children
}: Readonly<{ children: React.ReactNode }>) => (
  <div className="bg-card overflow-hidden rounded-lg border">
    <Table className="table-fixed">
      <TableHeader className="bg-muted [&_th]:text-muted-foreground">
        <TableRow>
          <TableHead scope="col">Name</TableHead>
          {/* The right padding ends the header where the dates end, left of each row's chevron. */}
          <TableHead className="w-35 pr-10 pl-0 text-right" scope="col">
            Created
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  </div>
)

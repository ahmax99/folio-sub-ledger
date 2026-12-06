import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/molecules'

export const InvitationTable = ({
  children
}: Readonly<{ children: React.ReactNode }>) => (
  <div
    className="bg-card overflow-hidden rounded-lg border"
    data-slot="invitation-table"
  >
    <Table className="table-fixed">
      <TableHeader className="bg-muted [&_th]:text-muted-foreground">
        <TableRow>
          <TableHead scope="col">
            <span className="hidden sm:inline">Email</span>
            <span className="sm:hidden">Invitation</span>
          </TableHead>
          <TableHead className="hidden w-28 sm:table-cell" scope="col">
            Role
          </TableHead>
          <TableHead
            className="hidden w-28 text-right sm:table-cell"
            scope="col"
          >
            Sent
          </TableHead>
          <TableHead
            className="hidden w-28 text-right sm:table-cell"
            scope="col"
          >
            Expires
          </TableHead>
          <TableHead className="w-24" scope="col">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  </div>
)

import { PORTFOLIO_COPY } from '../../constants/portfolioCopy'
import { useCreatePortfolio } from '../../hooks/useCreatePortfolio'

import { PortfolioNameDialog } from './PortfolioNameDialog'

const COPY = {
  title: PORTFOLIO_COPY.dialogTitle,
  description: PORTFOLIO_COPY.dialogDescription,
  submit: PORTFOLIO_COPY.submit
}

export const CreatePortfolioDialog = ({
  orgId,
  ...dialog
}: Readonly<
  { orgId: string } & Pick<
    React.ComponentProps<typeof PortfolioNameDialog>,
    'open' | 'onOpenChange' | 'finalFocus'
  >
>) => {
  const create = useCreatePortfolio(orgId)

  return (
    <PortfolioNameDialog
      {...dialog}
      copy={COPY}
      defaultName=""
      onSave={create.mutateAsync}
    />
  )
}

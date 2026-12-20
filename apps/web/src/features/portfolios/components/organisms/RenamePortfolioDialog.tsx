import type { Portfolio, PortfolioBody } from '@shared/config'

import { PORTFOLIO_COPY } from '../../constants/portfolioCopy'
import { useRenamePortfolio } from '../../hooks/useRenamePortfolio'

import { PortfolioNameDialog } from './PortfolioNameDialog'

const COPY = {
  title: PORTFOLIO_COPY.rename,
  description: PORTFOLIO_COPY.renameDescription,
  submit: PORTFOLIO_COPY.renameSubmit,
  failed: PORTFOLIO_COPY.renameFailed
}

export const RenamePortfolioDialog = ({
  orgId,
  portfolio,
  ...dialog
}: Readonly<
  { orgId: string; portfolio: Portfolio } & Pick<
    React.ComponentProps<typeof PortfolioNameDialog>,
    'open' | 'onOpenChange' | 'finalFocus'
  >
>) => {
  const rename = useRenamePortfolio()

  const save = async ({ name }: PortfolioBody) =>
    name === portfolio.name
      ? { status: 'renamed' as const, portfolio }
      : rename.mutateAsync({ orgId, portfolioId: portfolio.id, name })

  return (
    <PortfolioNameDialog
      {...dialog}
      copy={COPY}
      currentName={portfolio.name}
      onSave={save}
    />
  )
}

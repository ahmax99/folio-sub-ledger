import { useSuspenseQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { Can } from '@casl/react'

import { Button } from '@/components/atoms/Button'
import { SectionHeading } from '@/components/molecules'

import { PORTFOLIO_COPY, portfolioNoun } from '../../constants/portfolioCopy'
import { portfoliosQueryOptions } from '../../lib/queries'
import { PortfolioEmptyState } from '../molecules/PortfolioEmptyState'
import { PortfolioRow } from '../molecules/PortfolioRow'
import { PortfolioTable } from '../molecules/PortfolioTable'

import { CreatePortfolioDialog } from './CreatePortfolioDialog'

export const PortfolioList = ({ orgId }: Readonly<{ orgId: string }>) => {
  const { data: portfolios } = useSuspenseQuery(portfoliosQueryOptions(orgId))
  const [creating, setCreating] = useState(false)
  // Only one "New portfolio" button exists at a time; after the first create it is the title row's.
  const triggerRef = useRef<HTMLButtonElement>(null)
  const isEmpty = portfolios.length === 0

  const newPortfolio = (
    <Can a="Portfolio" I="create">
      <Button onClick={() => setCreating(true)} ref={triggerRef}>
        {PORTFOLIO_COPY.newPortfolio}
      </Button>
    </Can>
  )

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <SectionHeading
          as="h1"
          description={
            isEmpty ? undefined : (
              <>
                <span className="text-foreground font-mono">
                  {portfolios.length}
                </span>{' '}
                {portfolioNoun(portfolios.length)}
              </>
            )
          }
          title={PORTFOLIO_COPY.title}
        />
        {!isEmpty && newPortfolio}
      </div>
      {isEmpty ? (
        <PortfolioEmptyState action={newPortfolio} />
      ) : (
        <PortfolioTable>
          {portfolios.map((portfolio) => (
            <PortfolioRow
              key={portfolio.id}
              orgId={orgId}
              portfolio={portfolio}
            />
          ))}
        </PortfolioTable>
      )}
      <CreatePortfolioDialog
        finalFocus={triggerRef}
        onOpenChange={setCreating}
        open={creating}
        orgId={orgId}
      />
    </section>
  )
}

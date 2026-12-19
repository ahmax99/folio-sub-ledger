import { useSuspenseQuery } from '@tanstack/react-query'
import { notFound } from '@tanstack/react-router'
import { useRef, useState } from 'react'

import { Can } from '@casl/react'

import { Button } from '@/components/atoms/Button'
import { SectionHeading } from '@/components/molecules'

import { clientOf, PORTFOLIO_COPY } from '../../constants/portfolioCopy'
import { portfolioQueryOptions } from '../../lib/queries'
import { NoSourcesState } from '../molecules/NoSourcesState'

import { RenamePortfolioDialog } from './RenamePortfolioDialog'

export const PortfolioDetail = ({
  orgId,
  portfolioId,
  firmName
}: Readonly<{ orgId: string; portfolioId: string; firmName: string }>) => {
  const { data: portfolio } = useSuspenseQuery(
    portfolioQueryOptions(orgId, portfolioId)
  )
  const [renaming, setRenaming] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  // The loader checked this too; it turns null later when a rename or a refetch finds it gone.
  if (!portfolio) throw notFound()

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
        {/* Names wrap, never truncate: similar clients often differ only at the end. */}
        <div className="max-w-full min-w-0 wrap-anywhere">
          <SectionHeading
            as="h1"
            description={clientOf(firmName)}
            title={portfolio.name}
          />
        </div>
        <Can a="Portfolio" I="update">
          <Button
            onClick={() => setRenaming(true)}
            ref={triggerRef}
            variant="outline"
          >
            {PORTFOLIO_COPY.rename}
          </Button>
        </Can>
      </div>
      <NoSourcesState portfolioName={portfolio.name} />
      <RenamePortfolioDialog
        finalFocus={triggerRef}
        onOpenChange={setRenaming}
        open={renaming}
        orgId={orgId}
        portfolio={portfolio}
      />
    </section>
  )
}

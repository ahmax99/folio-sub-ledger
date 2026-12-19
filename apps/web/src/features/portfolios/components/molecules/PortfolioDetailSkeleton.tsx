import { Skeleton } from '@/components/atoms/Skeleton'

export const PortfolioDetailSkeleton = () => (
  <section
    aria-busy="true"
    aria-label="Loading portfolio"
    className="flex flex-col gap-4"
  >
    <div
      aria-hidden="true"
      className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between"
    >
      <div className="flex w-full max-w-64 flex-col gap-1">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-5 w-48 max-w-full" />
      </div>
      <Skeleton className="h-9 w-35" />
    </div>
    <Skeleton aria-hidden="true" className="h-48 w-full" />
  </section>
)

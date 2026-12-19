import type { Portfolio } from '@shared/config'

// A taken name is an expected outcome shown on the form, so it crosses to the browser as a value.
export type CreatePortfolioOutcome =
  | { status: 'created'; portfolio: Portfolio }
  | { status: 'name_taken' }

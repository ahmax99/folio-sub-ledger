import {
  OrganizationModel,
  type Portfolio,
  PortfolioModel
} from '@shared/config'
import { z } from 'zod'

// Which portfolio a call is about; both ids come from the page's URL.
export const portfolioRef = OrganizationModel.orgIdParams.extend({
  portfolioId: PortfolioModel.portfolioIdParams.shape.id
})

export const portfolioRename = PortfolioModel.portfolioBody.extend(
  portfolioRef.shape
)

export type PortfolioRef = z.infer<typeof portfolioRef>
export type PortfolioRename = z.infer<typeof portfolioRename>

// A taken name is an expected outcome shown on the form, so it crosses to the browser as a value.
export type CreatePortfolioOutcome =
  | { status: 'created'; portfolio: Portfolio }
  | { status: 'name_taken' }

export type RenamePortfolioOutcome =
  | { status: 'renamed'; portfolio: Portfolio }
  | { status: 'name_taken' }
  | { status: 'not_found' }

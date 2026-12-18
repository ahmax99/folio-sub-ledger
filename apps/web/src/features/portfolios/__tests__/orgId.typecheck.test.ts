import { OrganizationModel, PortfolioModel } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import type { createPortfolio, fetchPortfolios } from '../portfolios.functions'

// Never called: the @ts-expect-error lines fail `vp check` if orgId becomes optional.
export const missingOrgIdFailsTypeCheck = (
  fetch: typeof fetchPortfolios,
  create: typeof createPortfolio
) => {
  // @ts-expect-error orgId is required
  void fetch({ data: {} })
  // @ts-expect-error orgId is required
  void create({ data: { name: 'x' } })
}

describe('portfolio server function input', () => {
  it('the create input schema rejects a call without orgId', () => {
    const createInput = PortfolioModel.portfolioBody.extend(
      OrganizationModel.orgIdParams.shape
    )

    expect(createInput.safeParse({ name: 'x' }).success).toBe(false)
  })
})

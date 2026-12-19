import { OrganizationModel, PortfolioModel } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import type {
  createPortfolio,
  fetchPortfolio,
  fetchPortfolios,
  renamePortfolio
} from '../portfolios.functions'
import { portfolioRef, portfolioRename } from '../schemas/portfolio.schema'

const ID = '0193a000-0000-7000-8000-0000000000aa'

// Never called: the @ts-expect-error lines fail `vp check` if an id becomes optional.
export const missingOrgIdFailsTypeCheck = (
  fetch: typeof fetchPortfolios,
  create: typeof createPortfolio,
  fetchOne: typeof fetchPortfolio,
  rename: typeof renamePortfolio
) => {
  // @ts-expect-error orgId is required
  void fetch({ data: {} })
  // @ts-expect-error orgId is required
  void create({ data: { name: 'x' } })
  // @ts-expect-error orgId is required
  void fetchOne({ data: { portfolioId: ID } })
  // @ts-expect-error portfolioId is required
  void fetchOne({ data: { orgId: ID } })
  // @ts-expect-error orgId is required
  void rename({ data: { portfolioId: ID, name: 'x' } })
  // @ts-expect-error portfolioId is required
  void rename({ data: { orgId: ID, name: 'x' } })
}

describe('portfolio server function input', () => {
  it('the create input schema rejects a call without orgId', () => {
    const createInput = PortfolioModel.portfolioBody.extend(
      OrganizationModel.orgIdParams.shape
    )

    expect(createInput.safeParse({ name: 'x' }).success).toBe(false)
  })

  it('the read and rename schemas reject an orgId or portfolioId that is not a UUID', () => {
    const valid = { orgId: ID, portfolioId: ID, name: 'x' }

    for (const schema of [portfolioRef, portfolioRename]) {
      expect(schema.safeParse(valid).success).toBe(true)
      expect(schema.safeParse({ ...valid, orgId: 'a' }).success).toBe(false)
      expect(schema.safeParse({ ...valid, portfolioId: 'a' }).success).toBe(
        false
      )
    }
  })
})

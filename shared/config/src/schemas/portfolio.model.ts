import { z } from 'zod'

import { PORTFOLIO_MESSAGES } from '../constants/portfolioMessages.js'

// NFC before trimming, so composed and decomposed spellings hit the same unique index.
const name = z
  .string({ error: PORTFOLIO_MESSAGES.nameRequired })
  .normalize('NFC')
  .trim()
  .min(1, PORTFOLIO_MESSAGES.nameRequired)
  .max(120, PORTFOLIO_MESSAGES.nameTooLong)

const portfolio = z.object({
  id: z.uuid(),
  name: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime()
})

export const PortfolioModel = {
  name,
  // POST and PATCH; z.object strips id, orgId and createdAt, so a body can't set them.
  portfolioBody: z.object({ name }),
  portfolioIdParams: z.object({ id: z.uuid() }),
  portfolio,
  portfolioList: z.array(portfolio)
}

export type PortfolioBody = z.infer<typeof PortfolioModel.portfolioBody>
export type PortfolioIdParams = z.infer<typeof PortfolioModel.portfolioIdParams>
export type Portfolio = z.infer<typeof PortfolioModel.portfolio>
export type PortfolioList = z.infer<typeof PortfolioModel.portfolioList>

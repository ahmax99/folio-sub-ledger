import { Elysia } from 'elysia'

import { PortfolioService } from '@/modules/portfolios/portfolio.service.js'

export const portfolioPlugin = new Elysia({
  name: 'portfolio-plugin'
}).decorate({ portfolioService: PortfolioService })

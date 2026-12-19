import { describe, expect, it } from 'vite-plus/test'

import { PORTFOLIO_MESSAGES } from '../../constants/portfolioMessages.js'
import { PortfolioModel } from '../portfolio.model.js'

const composed = 'Café'
const decomposed = 'Café'

describe('PortfolioModel.portfolioBody', () => {
  it('trims and NFC-normalises the name', () => {
    expect(
      PortfolioModel.portfolioBody.parse({ name: ` ${decomposed} ` })
    ).toEqual({ name: composed })
  })

  it.each([
    ['empty', ''],
    ['whitespace-only', '   '],
    ['121 characters', 'a'.repeat(121)],
    ['missing', undefined]
  ])('rejects a %s name with a fixed message', (_label, name) => {
    const result = PortfolioModel.portfolioBody.safeParse({ name })

    expect(result.success).toBe(false)
    const messages = result.error?.issues.map((issue) => issue.message) ?? []
    expect(messages.length).toBeGreaterThan(0)
    for (const message of messages) {
      expect(Object.values(PORTFOLIO_MESSAGES)).toContain(message)
      if (name?.trim()) expect(message).not.toContain(name)
    }
  })

  it('accepts a 120-character name', () => {
    const name = 'a'.repeat(120)

    expect(PortfolioModel.portfolioBody.parse({ name })).toEqual({ name })
  })

  it('strips id, orgId and createdAt from the body', () => {
    expect(
      PortfolioModel.portfolioBody.parse({
        name: 'Acme',
        id: crypto.randomUUID(),
        orgId: crypto.randomUUID(),
        createdAt: new Date().toISOString()
      })
    ).toEqual({ name: 'Acme' })
  })
})

describe('PortfolioModel.portfolioIdParams', () => {
  it('rejects a malformed id', () => {
    expect(
      PortfolioModel.portfolioIdParams.safeParse({ id: 'not-a-uuid' }).success
    ).toBe(false)
  })
})

import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import { PortfolioEmptyState } from '../PortfolioEmptyState'
import { PortfolioRow } from '../PortfolioRow'
import { PortfolioTable } from '../PortfolioTable'

const portfolio = {
  id: '0193a000-0000-7000-8000-000000000101',
  name: 'Acme Trust',
  createdAt: '2026-12-05T23:30:00.000Z',
  updatedAt: '2026-12-05T23:30:00.000Z'
}

describe('PortfolioTable', () => {
  it('renders Name and Created as th scope=col', async () => {
    await renderWithProviders(<PortfolioTable>{null}</PortfolioTable>)

    for (const name of ['Name', 'Created'])
      expect(
        screen.getByRole('columnheader', { name }).getAttribute('scope')
      ).toBe('col')
  })

  it('the Created cell is right-aligned monospace and reads D Mon YYYY with a dateTime attribute', async () => {
    await renderWithProviders(
      <PortfolioTable>
        <PortfolioRow portfolio={portfolio} />
      </PortfolioTable>
    )

    // Names wrap: a cut-off name could not be read anywhere else.
    const name = screen.getByRole('cell', { name: 'Acme Trust' })
    expect(name.className).toContain('break-words')
    expect(name.className).not.toContain('truncate')
    const time = screen.getByText('5 Dec 2026')
    expect(time.tagName).toBe('TIME')
    expect(time.getAttribute('dateTime')).toBe(portfolio.createdAt)
    expect(time.className).toContain('font-mono')
    expect(time.closest('td')?.className).toContain('text-right')
  })
})

describe('PortfolioEmptyState', () => {
  it("shows the spec's title and body and renders the action only when given", async () => {
    const { unmount } = await renderWithProviders(<PortfolioEmptyState />)

    expect(
      screen.getByRole('heading', { level: 2, name: 'No portfolios yet' })
    ).toBeDefined()
    const body = screen.getByText(/one per client/).textContent ?? ''
    expect(body).toContain('one per client (one taxpayer or entity)')
    expect(body).toContain('not a group of wallets')
    expect(document.body.textContent).not.toMatch(/tax setting|cost.basis/i)
    expect(screen.queryByRole('button')).toBeNull()
    unmount()

    await renderWithProviders(
      <PortfolioEmptyState
        action={<button type="button">New portfolio</button>}
      />
    )
    expect(screen.getByRole('button', { name: 'New portfolio' })).toBeDefined()
  })
})

import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import { PortfolioEmptyState } from '../PortfolioEmptyState'
import { PortfolioRow } from '../PortfolioRow'
import { PortfolioTable } from '../PortfolioTable'

const ORG = '0193a000-0000-7000-8000-0000000000aa'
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
        <PortfolioRow orgId={ORG} portfolio={portfolio} />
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

describe('PortfolioRow', () => {
  const renderRow = () =>
    renderWithProviders(
      <PortfolioTable>
        <PortfolioRow orgId={ORG} portfolio={portfolio} />
      </PortfolioTable>
    )

  it('has exactly one link, named by the portfolio name only, to its page', async () => {
    await renderRow()

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0]?.textContent).toBe('Acme Trust')
    expect(links[0]?.getAttribute('href')).toBe(
      `/firms/${ORG}/portfolios/${portfolio.id}`
    )
    expect(
      document.querySelector('tbody svg')?.getAttribute('aria-hidden')
    ).toBe('true')
  })

  // Layout is checked in a browser; this pins what makes the whole row the link's target.
  it('the link covers the row, and its focus ring differs from hover', async () => {
    await renderRow()

    const link = screen.getByRole('link')
    // Safari ignores position: relative on a <tr>, which would stack every overlay on the whole table.
    expect(link.closest('td')?.className).toMatch(/\brelative\b/)
    expect(link.closest('tr')?.className).not.toMatch(/\brelative\b/)
    // The overlay reaches over the Created column by exactly that column's width.
    expect(link.className).toContain('after:-right-35')
    expect(
      screen.getByRole('columnheader', { name: 'Created' }).className
    ).toContain('w-35')
    expect(link.className).toContain('focus-visible:after:ring-2')
    expect(link.closest('tr')?.className).toContain('hover:bg-muted')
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

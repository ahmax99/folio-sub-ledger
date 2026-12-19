import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import { NoSourcesState } from '../NoSourcesState'

describe('NoSourcesState', () => {
  it('names the client, says sources cannot be added yet, and offers no action, date or tax setting', async () => {
    await renderWithProviders(<NoSourcesState portfolioName="Acme Trust" />)

    const title = screen.getByRole('heading', {
      level: 2,
      name: 'No sources yet'
    })
    const text = title.closest('[data-slot="empty"]')?.textContent ?? ''
    expect(text).toContain(
      "Acme Trust has none, because adding sources isn't available in Folio yet."
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(text).not.toMatch(/\d|import|soon|tax|cost.basis/i)
  })
})

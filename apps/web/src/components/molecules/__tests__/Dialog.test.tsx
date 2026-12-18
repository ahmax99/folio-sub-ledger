import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '../Dialog'

const renderDialog = (onOpenChange = vi.fn()) =>
  renderWithProviders(
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New portfolio</DialogTitle>
          <DialogDescription>One per client.</DialogDescription>
        </DialogHeader>
        <input aria-label="Portfolio name" />
      </DialogContent>
    </Dialog>
  )

describe('Dialog', () => {
  it("renders title and description as the dialog's accessible name and description", async () => {
    await renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'New portfolio' })
    expect(dialog.getAttribute('data-slot')).toBe('dialog-content')
    const describedBy = dialog.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'One per client.'
    )
  })

  it('the close button is labelled Close and calls onOpenChange(false)', async () => {
    const onOpenChange = vi.fn()
    const { user } = await renderDialog(onOpenChange)

    await user.click(await screen.findByRole('button', { name: 'Close' }))

    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })

  it('Escape calls onOpenChange(false)', async () => {
    const onOpenChange = vi.fn()
    const { user } = await renderDialog(onOpenChange)
    await screen.findByRole('dialog')

    await user.keyboard('{Escape}')

    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })
})

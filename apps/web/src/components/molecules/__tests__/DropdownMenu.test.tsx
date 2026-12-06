import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vite-plus/test'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '../DropdownMenu'

const renderMenu = (onValueChange = vi.fn(), onRemove = vi.fn()) => {
  render(
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Actions">…</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup onValueChange={onValueChange} value="a">
          <DropdownMenuLabel>Change role</DropdownMenuLabel>
          <DropdownMenuRadioItem value="a">Alpha</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="b">Beta</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onRemove} variant="destructive">
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return { user: userEvent.setup(), onValueChange, onRemove }
}

describe('DropdownMenu', () => {
  it('opens on trigger click with radio items and a plain item', async () => {
    const { user } = renderMenu()

    await user.click(screen.getByRole('button', { name: 'Actions' }))

    expect(await screen.findByRole('menu')).toBeTruthy()
    expect(
      screen.getAllByRole('menuitemradio').map((item) => item.textContent)
    ).toEqual(['Alpha', 'Beta'])
    expect(
      screen
        .getByRole('menuitemradio', { name: 'Alpha' })
        .getAttribute('aria-checked')
    ).toBe('true')
    expect(screen.getByRole('menuitem', { name: 'Remove' })).toBeTruthy()
  })

  it('reports the chosen radio value', async () => {
    const { user, onValueChange } = renderMenu()

    await user.click(screen.getByRole('button', { name: 'Actions' }))
    await user.click(await screen.findByRole('menuitemradio', { name: 'Beta' }))

    expect(onValueChange.mock.calls[0]?.[0]).toBe('b')
  })

  it('reports item clicks', async () => {
    const { user, onRemove } = renderMenu()

    await user.click(screen.getByRole('button', { name: 'Actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Remove' }))

    expect(onRemove).toHaveBeenCalled()
  })

  it('closes on Escape', async () => {
    const { user } = renderMenu()

    await user.click(screen.getByRole('button', { name: 'Actions' }))
    await screen.findByRole('menu')
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })

  it('closes on an outside click', async () => {
    const { user } = renderMenu()

    await user.click(screen.getByRole('button', { name: 'Actions' }))
    await screen.findByRole('menu')
    await user.click(document.body)

    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })
})

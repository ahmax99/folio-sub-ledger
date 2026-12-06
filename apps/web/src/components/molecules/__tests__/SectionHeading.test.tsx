import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'

import { SectionHeading } from '../SectionHeading'

describe('SectionHeading', () => {
  it('renders an h2 by default with its description', () => {
    render(<SectionHeading description="3 pending" title="Invitations" />)

    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Invitations'
    })
    expect(heading.getAttribute('tabindex')).toBeNull()
    expect(screen.getByText('3 pending')).toBeTruthy()
  })

  it('renders the requested level and leaves out an empty description', () => {
    const { container } = render(<SectionHeading as="h1" title="Members" />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Members' })
    ).toBeTruthy()
    expect(container.querySelector('p')).toBeNull()
  })

  it('can take focus from code when focusable', () => {
    render(<SectionHeading focusable id="pending" title="Pending" />)

    const heading = screen.getByRole('heading', { name: 'Pending' })
    heading.focus()
    expect(heading.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(heading)
  })
})

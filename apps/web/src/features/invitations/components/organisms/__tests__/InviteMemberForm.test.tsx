import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

const ORG_ID = '0193a000-0000-7000-8000-0000000000aa'

import { inviteMember } from '../../../invitations.functions'
import { InviteMemberForm } from '../InviteMemberForm'

import { invitation } from './fixtures'

vi.mock('../../../invitations.functions', () => ({
  fetchInvitations: vi.fn(),
  inviteMember: vi.fn(),
  revokeInvitation: vi.fn()
}))

beforeEach(() => vi.mocked(inviteMember).mockReset())

describe('InviteMemberForm', () => {
  it('rejects an invalid email before submitting', async () => {
    const { user } = await renderWithProviders(
      <InviteMemberForm orgId={ORG_ID} />
    )

    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.click(screen.getByRole('button', { name: /send invitation/i }))

    expect(
      await screen.findByText('Enter an email address, like name@yourfirm.com.')
    ).toBeDefined()
    expect(inviteMember).not.toHaveBeenCalled()
  })

  it('offers only Analyst and Reviewer', async () => {
    const { user } = await renderWithProviders(
      <InviteMemberForm orgId={ORG_ID} />
    )

    await user.click(screen.getByRole('combobox', { name: 'Role' }))

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Analyst'),
      expect.stringContaining('Reviewer')
    ])
  })

  it('sends the invitation and confirms it', async () => {
    vi.mocked(inviteMember).mockResolvedValue({
      status: 'sent',
      invitation: invitation(1, { email: 'new@acme.test' })
    })
    const { user } = await renderWithProviders(
      <InviteMemberForm orgId={ORG_ID} />
    )

    await user.type(screen.getByLabelText('Email'), 'New@Acme.test ')
    await user.click(screen.getByRole('button', { name: /send invitation/i }))

    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('new@acme.test')
    )
    expect(inviteMember).toHaveBeenCalledWith({
      data: { email: 'new@acme.test', role: 'ANALYST', orgId: ORG_ID }
    })
  })

  it('shows the invitation limits when the firm reached them', async () => {
    vi.mocked(inviteMember).mockResolvedValue({
      status: 'refused',
      reason: 'limit_reached',
      message: 'Your firm has sent too many invitations. Try again later.'
    })
    const { user } = await renderWithProviders(
      <InviteMemberForm orgId={ORG_ID} />
    )

    await user.type(screen.getByLabelText('Email'), 'new@acme.test')
    await user.click(screen.getByRole('button', { name: /send invitation/i }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Invitation limit reached')
    expect(alert.textContent).toContain('20 invitations an hour')
  })

  it('puts an already-a-member refusal on the email field', async () => {
    vi.mocked(inviteMember).mockResolvedValue({
      status: 'refused',
      reason: 'already_member',
      message: 'This person is already a member of your firm'
    })
    const { user } = await renderWithProviders(
      <InviteMemberForm orgId={ORG_ID} />
    )

    await user.type(screen.getByLabelText('Email'), 'jane@acme.test')
    await user.click(screen.getByRole('button', { name: /send invitation/i }))

    expect(
      await screen.findByText('This person is already a member of your firm')
    ).toBeDefined()
    expect(screen.getByLabelText('Email')).toHaveProperty(
      'value',
      'jane@acme.test'
    )
  })
})

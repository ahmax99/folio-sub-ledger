import { render } from '@react-email/components'
import { describe, expect, it, vi } from 'vite-plus/test'

import { deliverInvitationEmail } from '../invitationEmail.server'

const send = vi.hoisted(() => vi.fn())

vi.mock('resend', () => ({
  Resend: class {
    emails = { send }
  }
}))
vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))
// The node project runs with NODE_ENV=production, whose JSX runtime has no jsxDEV.
vi.mock('react/jsx-dev-runtime', async () => {
  const runtime = await import('react/jsx-runtime')

  return { ...runtime, jsxDEV: runtime.jsx }
})

const token =
  '01938f3e-0000-7000-8000-000000000000.abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG'

const deliver = async () => {
  send.mockResolvedValue({ data: { id: 'e1' }, error: null })
  const result = await deliverInvitationEmail({
    email: 'invitee@example.com',
    organizationName: 'Northwind Accounting',
    role: 'REVIEWER',
    token
  })
  const [message] = send.mock.lastCall!

  return { result, message, html: await render(message.react) }
}

describe('deliverInvitationEmail', () => {
  it('sends to the invitee with a subject naming the firm', async () => {
    const { result, message } = await deliver()

    expect(result.isOk()).toBe(true)
    expect(message).toMatchObject({
      to: ['invitee@example.com'],
      subject: 'Northwind Accounting invited you to Folio'
    })
  })

  it('renders the firm, the role label, why they got it and what ignoring it does', async () => {
    const { html } = await deliver()

    expect(html).toContain('Northwind Accounting')
    expect(html).toContain('Reviewer')
    expect(html).toContain('entered your email address')
    expect(html).toContain('no account is created')
    expect(html).toContain('expires in 7 days')
  })

  it('puts the token after # in the link, never in the path or query', async () => {
    const { html } = await deliver()
    const href = html.match(/href="([^"]*invitations\/accept[^"]*)"/)?.[1]

    expect(href).toBe(`http://app.test/invitations/accept#${token}`)
    expect(html.split(token).length - 1).toBe(1)
  })
})

import { createElement } from 'react'

import { ERROR_DEFINITIONS } from '@shared/config'
import { describe, expect, it, vi } from 'vite-plus/test'

import { sendEmail } from '../sendEmail.server'

const send = vi.hoisted(() => vi.fn())

vi.mock('resend', () => ({
  Resend: class {
    emails = { send }
  }
}))
vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))

const email = {
  user: { email: 'a@example.com', name: 'A' },
  subject: 'Hello',
  react: createElement('p', null, 'Hi')
}

describe('sendEmail', () => {
  it('sends from the configured address to the user', async () => {
    send.mockResolvedValue({ data: { id: 'e1' }, error: null })

    const result = await sendEmail(email)

    expect(result._unsafeUnwrap()).toEqual({ id: 'e1' })
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Folio <noreply@example.com>',
        to: ['a@example.com'],
        subject: 'Hello'
      })
    )
  })

  // Resend's text can name addresses or account settings: it goes to Sentry as the cause, never to the caller.
  it('returns the generic internal error when Resend rejects the email, keeping its text as the cause', async () => {
    send.mockResolvedValue({
      data: null,
      error: { message: 'Bad sender owner@acme.test' }
    })

    const error = (await sendEmail(email))._unsafeUnwrapErr()

    expect(error).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: ERROR_DEFINITIONS.INTERNAL_ERROR.message
    })
    expect((error.cause as Error).message).toBe('Bad sender owner@acme.test')
  })
})

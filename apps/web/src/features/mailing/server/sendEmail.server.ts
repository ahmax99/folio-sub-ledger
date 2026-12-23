import { AppError, type EmailUser } from '@shared/config'
import { type CreateEmailResponse, Resend } from 'resend'

import { env } from '@/config/env.server'
import { catchAsyncError } from '@/features/error/utils/catchError'

const resend = new Resend(env.RESEND_API_KEY)

interface SendEmailParams {
  user: EmailUser
  subject: string
  react: React.ReactElement
}

const unwrapResendResponse = ({ data, error }: CreateEmailResponse) => {
  // The caller gets the generic message: Resend's text can name addresses or account settings.
  if (error)
    throw new AppError('INTERNAL_ERROR', undefined, undefined, {
      cause: new Error(error.message)
    })

  return data
}

export const sendEmail = ({ user, subject, react }: SendEmailParams) =>
  catchAsyncError(
    resend.emails
      .send({
        from: `Folio <${env.FROM_EMAIL}>`,
        to: [user.email],
        subject,
        react
      })
      .then(unwrapResendResponse)
  )

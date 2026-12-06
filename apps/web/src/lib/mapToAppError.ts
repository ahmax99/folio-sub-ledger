import { ForbiddenError } from '@casl/ability'
import { ERROR_DEFINITIONS, ErrorModel, type ErrorCode } from '@shared/config'
import { HTTPError } from 'ky'

import { AppError } from '@/features/error/lib/AppError'

const STATUS_TO_CODE = Object.fromEntries(
  Object.entries(ERROR_DEFINITIONS).map(([code, { status }]) => [status, code])
) as Partial<Record<number, ErrorCode>>

const stringifyUnknownError = (error: unknown) => {
  switch (typeof error) {
    case 'string':
      return error
    case 'object':
      if (error === null) return 'null'

      return JSON.stringify(error)
    default:
      return String(error)
  }
}

const fromHttpError = (error: HTTPError) => {
  const body = ErrorModel.errorBody.safeParse(error.data)

  return new AppError(
    STATUS_TO_CODE[error.response.status] ?? 'INTERNAL_ERROR',
    body.data?.error.message,
    body.data?.error.fields
  )
}

export const mapToAppError = (error: unknown) => {
  switch (true) {
    case error instanceof AppError:
      return error
    case error instanceof ForbiddenError:
      return new AppError('FORBIDDEN', error.message)
    case error instanceof HTTPError:
      return fromHttpError(error)
    // `cause` keeps the original stack, which Sentry shows as a linked error.
    case error instanceof Error:
      return new AppError('INTERNAL_ERROR', error.message, undefined, {
        cause: error
      })
    default:
      return new AppError('INTERNAL_ERROR', stringifyUnknownError(error))
  }
}

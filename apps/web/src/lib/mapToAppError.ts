import { ForbiddenError } from '@casl/ability'
import {
  ERROR_DEFINITIONS,
  ErrorModel,
  type ErrorCode,
  AppError,
  stringifyUnknownError
} from '@shared/config'
import { HTTPError } from 'ky'

const STATUS_TO_CODE = Object.fromEntries(
  Object.entries(ERROR_DEFINITIONS).map(([code, { status }]) => [status, code])
) as Partial<Record<number, ErrorCode>>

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
    // The caller gets the generic message: the thrown text can quote SQL or client data. Sentry gets it
    // as the cause, which keeps the original stack as a linked error.
    case error instanceof Error:
      return new AppError('INTERNAL_ERROR', undefined, undefined, {
        cause: error
      })
    default:
      return new AppError('INTERNAL_ERROR', undefined, undefined, {
        cause: new Error(stringifyUnknownError(error))
      })
  }
}

import { ForbiddenError } from '@casl/ability'
import { AppError, stringifyUnknownError } from '@shared/config'
import { ResultAsync } from 'neverthrow'

import { captureError } from '@/error/utils/captureError.js'

export const mapToAppError = (error: unknown) => {
  switch (true) {
    case error instanceof AppError:
      return error
    case error instanceof ForbiddenError:
      return new AppError('FORBIDDEN', error.message)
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

export const catchAsyncError = <T>(promise: Promise<T>) =>
  ResultAsync.fromPromise(promise, mapToAppError).orTee(captureError)

import type { AppError } from '@shared/config'
import type { ResultAsync } from 'neverthrow'

import { catchAsyncError } from '@/features/error/utils/catchError'

export const handleApiError = async <T>(
  resultAsync: ResultAsync<T, AppError>
) => {
  const result = await resultAsync

  if (result.isErr()) throw result.error

  return result.value
}

// For server functions: errors leave as AppError, so the client keeps the backend's status and fields.
export const callApi = <T>(promise: Promise<T>) =>
  handleApiError(catchAsyncError(promise))

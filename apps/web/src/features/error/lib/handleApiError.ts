import type { AppError } from '@shared/config'
import type { ResultAsync } from 'neverthrow'

export const handleApiError = async <T>(
  resultAsync: ResultAsync<T, AppError>
) => {
  const result = await resultAsync

  if (result.isErr()) throw result.error

  return result.value
}

import type { AppError } from '@shared/config'
import type { ResultAsync } from 'neverthrow'

export const handleApiError = <T>(resultAsync: ResultAsync<T, AppError>) =>
  resultAsync.match(
    (value) => value,
    (error) => {
      throw error
    }
  )

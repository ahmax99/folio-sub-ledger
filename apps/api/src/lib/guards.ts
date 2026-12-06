import { AppError } from '@shared/config'
import { errAsync, okAsync, type ResultAsync } from 'neverthrow'

// 404 when the lookup found nothing; queries are scoped by organization, so another firm's row lands here too.
export const requireFound = <T>(
  result: ResultAsync<T | null, AppError>,
  message: string
) =>
  result.andThen((record) =>
    record === null
      ? errAsync<T, AppError>(new AppError('NOT_FOUND', message))
      : okAsync<T, AppError>(record)
  )

// 403 unless the caller's ability allowed it; starts a chain or sits inside `andThen`.
export const requirePermission = (allowed: boolean, message: string) =>
  allowed
    ? okAsync<void, AppError>(undefined)
    : errAsync<void, AppError>(new AppError('FORBIDDEN', message))

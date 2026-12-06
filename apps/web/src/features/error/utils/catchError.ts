import { Result, ResultAsync } from 'neverthrow'

import { mapToAppError } from '../lib/mapToAppError'

import { captureError } from './captureError'

export const catchSyncError = <T>(fn: () => T) =>
  Result.fromThrowable(fn, mapToAppError)()

// 4xx errors are expected refusals the UI handles; only server faults reach Sentry.
export const catchAsyncError = <T>(promise: Promise<T>) =>
  ResultAsync.fromPromise(promise, mapToAppError).orTee((error) => {
    if (error.status >= 500) captureError(error)
  })

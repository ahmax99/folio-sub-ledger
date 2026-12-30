import {
  ERROR_DEFINITIONS,
  type ErrorCode
} from '../constants/errorDefinition.js'
import type { ErrorBody, FieldErrors } from '../schemas/error.model.js'

export class AppError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly fields: FieldErrors | undefined

  constructor(
    code: ErrorCode,
    message?: string,
    fields?: FieldErrors,
    options?: ErrorOptions
  ) {
    const definition = ERROR_DEFINITIONS[code]
    super(message ?? definition.message, options)
    this.code = code
    this.status = definition.status
    this.fields = fields
  }
}

/** The message for a thrown value that is not an `Error`. */
export const stringifyUnknownError = (error: unknown) => {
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

/** The `ErrorBody` JSON response both apps send for an `AppError`. */
export const toErrorResponse = (error: AppError) => {
  const body: ErrorBody = {
    error: { message: error.message, fields: error.fields }
  }

  return Response.json(body, { status: error.status })
}

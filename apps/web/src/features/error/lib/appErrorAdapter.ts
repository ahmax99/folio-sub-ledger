import { createSerializationAdapter } from '@tanstack/react-router'

import {
  AppError,
  ERROR_DEFINITIONS,
  ErrorModel,
  type ErrorCode,
  type FieldErrors
} from '@shared/config'

// The types say what this side sends; fromSerializable still checks every value at run time.
type SerializedAppError = {
  code: string
  message: string
  fields?: FieldErrors
}

const fieldsSchema = ErrorModel.errorBody.shape.error.shape.fields

const isErrorCode = (code: unknown): code is ErrorCode =>
  typeof code === 'string' && Object.hasOwn(ERROR_DEFINITIONS, code)

/** Carries an `AppError` from a server function to the browser, so the client keeps its code, status and fields. */
export const appErrorAdapter = createSerializationAdapter({
  key: 'AppError',
  test: (value): value is AppError => value instanceof AppError,
  // An allow-list of what toErrorResponse sends, plus the code: the cause and stack stay on the server.
  toSerializable: (error: AppError): SerializedAppError => ({
    code: error.code,
    message: error.message,
    ...(error.fields && { fields: error.fields })
  }),
  // Adapters also read client-to-server input, so nothing here is trusted.
  fromSerializable: ({ code, message, fields }: SerializedAppError) =>
    new AppError(
      isErrorCode(code) ? code : 'INTERNAL_ERROR',
      typeof message === 'string' ? message : undefined,
      fieldsSchema.safeParse(fields).data
    )
})

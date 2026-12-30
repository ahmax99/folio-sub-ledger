import { createSerializationAdapter } from '@tanstack/react-router'

import {
  AppError,
  ERROR_DEFINITIONS,
  ErrorModel,
  type ErrorCode,
  type FieldErrors
} from '@shared/config'

type SerializedAppError = {
  code: string
  message: string
  fields?: FieldErrors
}

const fieldsSchema = ErrorModel.errorBody.shape.error.shape.fields

const isErrorCode = (code: unknown): code is ErrorCode =>
  typeof code === 'string' && Object.hasOwn(ERROR_DEFINITIONS, code)

export const appErrorAdapter = createSerializationAdapter({
  key: 'AppError',
  test: (value): value is AppError => value instanceof AppError,
  toSerializable: (error: AppError): SerializedAppError => ({
    code: error.code,
    message: error.message,
    ...(error.fields && { fields: error.fields })
  }),
  fromSerializable: ({ code, message, fields }: SerializedAppError) =>
    new AppError(
      isErrorCode(code) ? code : 'INTERNAL_ERROR',
      typeof message === 'string' ? message : undefined,
      fieldsSchema.safeParse(fields).data
    )
})

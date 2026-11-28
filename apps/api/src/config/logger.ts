import { createPinoLogger } from '@bogeychan/elysia-logger'

import { env } from '@/config/env.js'
import {
  currentRequestContext,
  requestContextOf
} from '@/config/requestContext.js'
import { responseStatusOf } from '@/lib/requestMetrics.js'

export const logger = createPinoLogger({
  level: env.NODE_ENV === 'development' ? 'debug' : 'info',
  ...(env.NODE_ENV === 'development' && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:yyyy-mm-dd HH:MM:ss',
        ignore: 'pid,hostname'
      }
    }
  }),
  mixin: currentRequestContext,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-api-key"]',
      '*.password',
      '*.token',
      '*.secret'
    ],
    censor: '[REDACTED]'
  }
})

export const loggerPlugin = () =>
  logger.into({
    autoLogging: {
      // In production a successful request is already on its EMF line, under the same requestId, so only a 4xx or 5xx is logged.
      ignore: (ctx) =>
        env.NODE_ENV === 'production' &&
        (ctx.path === '/' ||
          ctx.path === '/health' ||
          (!ctx.isError && responseStatusOf(ctx) < 400))
    },
    // These lines are written after the handler returns, outside the store, and their formatter drops mixin fields.
    customProps: (ctx) => {
      const user = 'user' in ctx ? (ctx.user as { cognitoSub?: string }) : null

      return {
        ...requestContextOf(ctx.request),
        ...(user && { userId: user.cognitoSub })
      }
    }
  })

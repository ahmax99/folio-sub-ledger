import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'

export const env = createEnv({
  server: {
    AWS_REGION: z.string().min(1),
    BACKEND_PORT: z.string().min(1),
    COGNITO_USERPOOL_ID: z.string().min(1),
    COGNITO_CLIENT_ID: z.string().min(1),
    DEPLOY_ENVIRONMENT: z.enum(['local', 'dev', 'prod']),
    FRONTEND_URL: z.url(),
    METRICS_NAMESPACE: z.string().min(1),
    NODE_ENV: z.enum(['development', 'production']),
    S3_BUCKET_NAME: z.string().min(1),
    SENTRY_DSN: z.url(),
    SENTRY_ENVIRONMENT: z.string().min(1).default('local'),
    // Baked into the image from its tag at build time, read here at runtime.
    SENTRY_RELEASE: z.string().min(1).optional(),
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0)
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true
})

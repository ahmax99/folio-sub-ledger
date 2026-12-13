import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'

// Every variable is required unless its default is safe in every environment:
// NODE_ENV falls back to the strictest mode, and the Sentry labels only tag telemetry.
export const env = createEnv({
  server: {
    AWS_REGION: z.string().min(1),
    BACKEND_INTERNAL_URL: z.url(),
    BASE_URL: z.url(),
    COGNITO_CLIENT_ID: z.string().min(1),
    COGNITO_DOMAIN: z.string().min(1),
    COGNITO_USERPOOL_ID: z.string().min(1),
    CONTACT_TO_EMAIL: z.email(),
    DEPLOY_ENVIRONMENT: z.enum(['local', 'dev', 'prod']),
    FROM_EMAIL: z.email(),
    METRICS_NAMESPACE: z.string().min(1),
    NODE_ENV: z.enum(['development', 'production']).default('production'),
    RESEND_API_KEY: z.string().min(1),
    SENTRY_DSN: z.url().optional(),
    SENTRY_ENVIRONMENT: z.string().min(1).default('local'),
    SENTRY_RELEASE: z.string().min(1).optional(),
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),
    SESSION_SECRET: z.string().min(32)
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
  // Name the variables, so a misconfigured deploy says what to fix.
  onValidationError: (issues) => {
    const names = issues.map(({ path: [variable] = [] }) =>
      String(typeof variable === 'object' ? variable.key : variable)
    )

    throw new Error(`Invalid environment variables: ${names.join(', ')}`)
  }
})

import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const loadEnv = async () => {
  const { env } = await import('../env.server')

  return env
}

describe('env', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('loads when every required variable is set', async () => {
    await expect(loadEnv()).resolves.toMatchObject({
      COGNITO_CLIENT_ID: 'test-client'
    })
  })

  it.each([
    'AWS_REGION',
    'BACKEND_INTERNAL_URL',
    'BASE_URL',
    'COGNITO_CLIENT_ID',
    'COGNITO_DOMAIN',
    'COGNITO_USERPOOL_ID',
    'CONTACT_TO_EMAIL',
    'DEPLOY_ENVIRONMENT',
    'FROM_EMAIL',
    'METRICS_NAMESPACE',
    'RESEND_API_KEY',
    'SESSION_SECRET'
  ])('throws, naming %s, when it is missing', async (name) => {
    vi.stubEnv(name, '')

    await expect(loadEnv()).rejects.toThrow(name)
  })

  it.each([
    ['NODE_ENV', 'production'],
    ['SENTRY_ENVIRONMENT', 'local'],
    ['SENTRY_TRACES_SAMPLE_RATE', 0]
  ])('defaults %s to %s', async (name, value) => {
    vi.stubEnv(name, '')

    await expect(loadEnv()).resolves.toMatchObject({ [name]: value })
  })
})

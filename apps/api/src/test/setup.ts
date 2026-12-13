import { PrismaPg } from '@prisma/adapter-pg'
import { AppError } from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'
import { afterAll, beforeEach, vi } from 'vite-plus/test'

import { clearEmf } from '@/test/emf.js'
import type { MalformedToken, Token } from '@/test/identities.js'

// The app's singleton logs in as the runtime role, as the deployed API does.
vi.mock('@shared/neon', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/neon')>()
  const { runtimeDatabaseUrl } = await import('@/test/runtimeRole.js')

  return {
    ...actual,
    prisma: new actual.PrismaClient({
      adapter: new PrismaPg({
        connectionString: runtimeDatabaseUrl(process.env.TEST_DATABASE_URL!)
      })
    })
  }
})

vi.mock('@/modules/auth/jwt.js', async () => {
  const { identities, malformedIdentities } =
    await import('@/test/identities.js')

  return {
    verifyToken: (token: string) => {
      const identity = { ...malformedIdentities, ...identities }[
        token as Token | MalformedToken
      ]

      return identity
        ? okAsync(identity)
        : errAsync(new AppError('UNAUTHORIZED', 'Invalid or expired token'))
    }
  }
})

// Every test captures EMF lines instead of writing them to stdout.
vi.mock('@/config/metrics.js', async (importOriginal) => {
  const { withEmfCapture } = await import('@/test/emf.js')

  return withEmfCapture(
    await importOriginal<typeof import('@/config/metrics.js')>()
  )
})
vi.mock('@/error/utils/captureError.js', () => ({ captureError: vi.fn() }))
// Keep the real sendWithTimeout; only the network call is stubbed.
// A plain vi.fn, not vi.spyOn: restoreMocks would put the real send back after the first test.
vi.mock('@/lib/cognito.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/cognito.js')>()
  Object.assign(actual.cognitoClient, { send: vi.fn().mockResolvedValue({}) })

  return actual
})
// Resolves like the real client; a test that needs an object or a failure says so.
vi.mock('@/lib/s3.js', () => ({
  s3Client: { send: vi.fn().mockResolvedValue({}) }
}))

const { prisma } = await import('@shared/neon')
const { ownerPrisma } = await import('@/test/db.js')

beforeEach(clearEmf)

beforeEach(async () => {
  const tables = await ownerPrisma.$queryRaw<
    { tablename: string }[]
  >`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  if (tables.length === 0) return
  const names = tables.map(({ tablename }) => `"${tablename}"`).join(', ')
  await ownerPrisma.$executeRawUnsafe(
    `TRUNCATE ${names} RESTART IDENTITY CASCADE`
  )
})

afterAll(() => Promise.all([prisma.$disconnect(), ownerPrisma.$disconnect()]))

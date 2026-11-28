import { cors } from '@elysiajs/cors'
import { Elysia } from 'elysia'
import { helmet } from 'elysia-helmet'

import { env } from '@/config/env.js'
import { logger, loggerPlugin } from '@/config/logger.js'
import { markInitialized } from '@/config/metrics.js'
import { loadSecrets } from '@/config/secrets.js'
import { requestMetrics } from '@/lib/requestMetrics.js'
import { routes } from '@/routes/index.js'

await loadSecrets()

const app = new Elysia()
  .use(loggerPlugin)
  .use(requestMetrics)
  .use(helmet())
  .use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true
    })
  )
  .get('/', () => ({
    message: 'Folio API',
    version: '1.0.0',
    documentation: '/api/v1/openapi',
    endpoints: {
      users: '/api/v1/users'
    }
  }))
  .use(routes)
  .listen(env.BACKEND_PORT)

markInitialized()

logger.info(`🚀 Server running on port ${env.BACKEND_PORT}`)

export default app

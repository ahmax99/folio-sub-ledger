import { createServiceMetrics } from '@shared/config'
import pino from 'pino'

import { env } from '@/config/env.js'
import { currentRequestContext } from '@/config/requestContext.js'

// Written straight to stdout with no logger, so no binding, base field or level can join a line.
// Synchronous on purpose: a write deferred past the Lambda freeze would reach CloudWatch late.
export const { createEmitter, emitMetrics, emitRequest, markInitialized } =
  createServiceMetrics({
    service: 'api',
    namespace: env.METRICS_NAMESPACE,
    environment: env.DEPLOY_ENVIRONMENT,
    destination: pino.destination({ fd: 1 }),
    version: process.env.AWS_LAMBDA_FUNCTION_VERSION ?? 'local',
    provisioned:
      process.env.AWS_LAMBDA_INITIALIZATION_TYPE === 'provisioned-concurrency',
    currentRequestId: () => currentRequestContext().requestId
  })

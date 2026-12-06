import { z } from 'zod'

import {
  ERROR_DEFINITIONS,
  type ErrorCode
} from '../constants/errorDefinition.js'

export const TELEMETRY_SERVICES = ['api', 'bff'] as const
export type TelemetryService = (typeof TELEMETRY_SERVICES)[number]

export const METRICS = {
  requestDuration: {
    name: 'http.server.request.duration',
    unit: 'Milliseconds'
  },
  requestErrors: { name: 'http.server.request.errors', unit: 'Count' },
  coldStart: { name: 'faas.coldstart', unit: 'Count' },
  initDuration: { name: 'faas.init_duration', unit: 'Milliseconds' },
  dbOperationDuration: {
    name: 'db.client.operation.duration',
    unit: 'Milliseconds'
  },
  clientRequestDuration: {
    name: 'http.client.request.duration',
    unit: 'Milliseconds'
  }
} as const satisfies Record<string, { name: string; unit: MetricUnit }>

type MetricUnit = 'Milliseconds' | 'Count'
export type MetricKey = keyof typeof METRICS

// The only dimension set: every request-derived value stays a property, so cost stays flat.
export const METRIC_DIMENSIONS = [['service', 'environment']] as const

export const BILLED_METRICS = {
  api: [
    'requestDuration',
    'requestErrors',
    'coldStart',
    'initDuration',
    'dbOperationDuration'
  ],
  bff: [
    'requestDuration',
    'requestErrors',
    'coldStart',
    'initDuration',
    'clientRequestDuration'
  ]
} as const satisfies Record<TelemetryService, readonly MetricKey[]>

export const MAX_BILLED_COMBINATIONS = 15

// A fixed list, so an error message or a field value can never become a label.
export const ERROR_CLASSES = [
  ...(Object.keys(ERROR_DEFINITIONS) as [ErrorCode, ...ErrorCode[]]),
  'unhandled'
] as const

export type ErrorClass = (typeof ERROR_CLASSES)[number]

export const ROUTE_PLACEHOLDER = 'unmatched'
export const PAGE_ROUTE = 'page'

const label = z.string().max(200)

const propertyShape = {
  service: z.enum(TELEMETRY_SERVICES),
  environment: label,
  'faas.instance': z.uuid(),
  'faas.version': label,
  requestId: label.optional(),
  orgId: z.uuid().optional(),
  'http.route': label.optional(),
  'http.request.method': label.optional(),
  'http.response.status_code': z.number().int().optional(),
  durationMs: z.number().optional(),
  'error.type': z.enum(ERROR_CLASSES).optional(),
  'db.operation.name': label.optional(),
  'db.collection.name': label.optional(),
  'url.template': label.optional()
}

const metricShape = {
  [METRICS.requestDuration.name]: z.number().optional(),
  [METRICS.requestErrors.name]: z.number().optional(),
  [METRICS.coldStart.name]: z.number().optional(),
  [METRICS.initDuration.name]: z.number().optional(),
  [METRICS.dbOperationDuration.name]: z.number().optional(),
  [METRICS.clientRequestDuration.name]: z.number().optional()
}

// Strict on purpose: a key that is not listed here fails the privacy tests.
export const TelemetryModel = {
  properties: z.strictObject(propertyShape),
  record: z.strictObject({
    ...propertyShape,
    ...metricShape,
    _aws: z.strictObject({
      Timestamp: z.number(),
      CloudWatchMetrics: z.array(
        z.strictObject({
          Namespace: z.string(),
          Dimensions: z.array(z.array(z.string())),
          Metrics: z.array(
            z.strictObject({
              Name: z.string(),
              Unit: z.enum(['Milliseconds', 'Count'])
            })
          )
        })
      )
    })
  })
}

export type TelemetryProperties = z.infer<typeof TelemetryModel.properties>
export type TelemetryRecord = z.infer<typeof TelemetryModel.record>

interface BuildEmfRecordInput {
  namespace: string
  service: TelemetryService
  environment: string
  metrics: Partial<Record<MetricKey, number>>
  properties: Omit<TelemetryProperties, 'service' | 'environment'>
}

// Builds one CloudWatch EMF line. A metric left out of `metrics` is absent from the record and from `_aws.Metrics`.
export const buildEmfRecord = ({
  namespace,
  service,
  environment,
  metrics,
  properties
}: BuildEmfRecordInput) => {
  const present = (Object.keys(METRICS) as MetricKey[]).filter(
    (key) => metrics[key] !== undefined
  )

  return {
    ...properties,
    service,
    environment,
    ...Object.fromEntries(
      present.map((key) => [METRICS[key].name, metrics[key]])
    ),
    _aws: {
      Timestamp: Date.now(),
      CloudWatchMetrics: [
        {
          Namespace: namespace,
          Dimensions: METRIC_DIMENSIONS.map((set) => [...set]),
          Metrics: present.map((key) => ({
            Name: METRICS[key].name,
            Unit: METRICS[key].unit
          }))
        }
      ]
    }
  } satisfies Partial<TelemetryRecord> & Record<string, unknown>
}

export interface LineDestination {
  write: (line: string) => unknown
}

// Milliseconds since `start` (a performance.now() value), to two decimals.
export const elapsedMs = (start: number) =>
  Math.round((performance.now() - start) * 100) / 100

type EmitProperties = Omit<
  TelemetryProperties,
  'service' | 'environment' | 'faas.instance' | 'faas.version'
>

// One served request: the route, method, status and duration are always known by then.
type RequestLine = Pick<
  EmitProperties,
  'requestId' | 'orgId' | 'error.type'
> & {
  'http.route': string
  'http.request.method': string
  'http.response.status_code': number
  durationMs: number
}

interface ServiceMetricsInput {
  service: TelemetryService
  namespace: string
  environment: string
  destination: LineDestination
  // The Lambda function version, or 'local' off Lambda.
  version: string
  // True when Lambda started this process for provisioned concurrency.
  provisioned: boolean
  // The id of the request being served, if any, so every line joins that request's log lines.
  currentRequestId: () => string | undefined
}

// One app's emitter and cold-start state. Call it once per process; each app passes its own synchronous stdout.
export const createServiceMetrics = ({
  service,
  namespace,
  environment,
  destination,
  version,
  provisioned,
  currentRequestId
}: ServiceMetricsInput) => {
  // Random per process, so it ties to neither a user nor a firm.
  const instanceId = crypto.randomUUID()
  let coldStart = true
  let initMs: number | undefined

  // 1 for the first request this process serves, else 0. A provisioned init is never 1: no user waited for it.
  const takeColdStart = () => {
    const isFirst = coldStart
    coldStart = false

    return isFirst && !provisioned ? 1 : 0
  }

  const createEmitter = (target: LineDestination) => {
    const emitMetrics = (
      metrics: Partial<Record<MetricKey, number>>,
      properties: EmitProperties
    ) => {
      const record = buildEmfRecord({
        namespace,
        service,
        environment,
        metrics,
        properties: {
          'faas.instance': instanceId,
          'faas.version': version,
          ...properties,
          requestId: properties.requestId ?? currentRequestId()
        }
      })

      // Telemetry must never fail a request: a full stdout pipe can throw EAGAIN, and nothing useful can report it.
      try {
        target.write(`${JSON.stringify(record)}\n`)
      } catch {
        // Dropping one line is the cost of keeping the request alive.
      }
    }

    // The per-request line both apps write: duration, 5xx count, and the cold start on the first request only.
    const emitRequest = (line: RequestLine) => {
      const isColdStart = takeColdStart()
      const initDuration = isColdStart ? initMs : undefined

      emitMetrics(
        {
          requestDuration: line.durationMs,
          requestErrors: line['http.response.status_code'] >= 500 ? 1 : 0,
          coldStart: isColdStart,
          ...(initDuration !== undefined && { initDuration })
        },
        line
      )
    }

    return { emitMetrics, emitRequest }
  }

  return {
    createEmitter,
    ...createEmitter(destination),
    markInitialized: () => {
      initMs ??= Math.round(performance.now())
    }
  }
}

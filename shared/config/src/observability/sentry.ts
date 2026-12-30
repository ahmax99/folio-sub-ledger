// Typed structurally, not with Sentry's `Event`, so @shared/config needs no SDK and one scrubber serves the API, the BFF and the browser.
type ScrubbableEvent = {
  user?: Record<string, unknown>
  request?: {
    headers?: Record<string, string>
    cookies?: unknown
    data?: unknown
  }
}

type ScrubbableSpan = {
  name: string
  attributes: Record<string, unknown>
}

export type SentryRuntimeConfig = {
  dsn?: string | undefined
  environment: string
  release?: string | undefined
  tracesSampleRate: number
}

const REDACTED = '[Filtered]'

const SENSITIVE_HEADERS = ['authorization', 'cookie', 'x-id-token']

const isSensitiveHeader = (name: string) =>
  SENSITIVE_HEADERS.some((header) => name.toLowerCase().includes(header))

// Ids and SDK metadata look like base58 or hex runs; scrubbing them would break trace linking and symbolication.
const SKIPPED_KEYS = new Set([
  'event_id',
  'trace_id',
  'span_id',
  'parent_span_id',
  'release',
  'environment',
  'sdk',
  'debug_meta'
])

const BASE58 = '1-9A-HJ-NP-Za-km-z'

const PERSONAL_DATA_PATTERNS = [
  /[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi,
  /\b0x[\da-f]{40}\b/gi,
  /\b(?:bc1|tb1)[02-9ac-hj-np-z]{11,71}\b/gi,
  // Bitcoin legacy and Solana addresses; requiring a digit and a letter keeps ordinary words out.
  new RegExp(
    `\\b(?=[${BASE58}]*\\d)(?=[${BASE58}]*[A-Za-z])[${BASE58}]{26,44}\\b`,
    'g'
  )
]

const scrubString = (value: string) =>
  PERSONAL_DATA_PATTERNS.reduce(
    (scrubbed, pattern) => scrubbed.replace(pattern, REDACTED),
    value
  )

const scrubValue = (value: unknown): unknown => {
  if (typeof value === 'string') return scrubString(value)
  if (Array.isArray(value)) return value.map(scrubValue)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        SKIPPED_KEYS.has(key) ? entry : scrubValue(entry)
      ])
    )

  return value
}

const withoutSensitiveKeys = <T>(entries: Record<string, T>) =>
  Object.fromEntries(
    Object.entries(entries).filter(([name]) => !isSensitiveHeader(name))
  )

/** Removes credentials, request bodies, the user's IP, email and wallet addresses from a Sentry event before it leaves the process. */
export const scrubEvent = <T extends ScrubbableEvent>(event: T) => {
  const { request, user, ...rest } = event
  const scrubbed = scrubValue(rest) as T
  if (user) {
    const { ip_address: _ip, ...userRest } = user
    scrubbed.user = scrubValue(userRest) as NonNullable<T['user']>
  }
  if (!request) return scrubbed

  const { headers, cookies: _cookies, data: _data, ...requestRest } = request

  return {
    ...scrubbed,
    request: {
      ...(scrubValue(requestRest) as object),
      ...(headers && {
        headers: scrubValue(withoutSensitiveKeys(headers))
      })
    }
  }
}

/** The span counterpart of `scrubEvent`: SDK 11 streams spans, so transactions never reach `beforeSend*`. */
export const scrubSpan = <T extends ScrubbableSpan>(span: T) => ({
  ...span,
  name: scrubString(span.name),
  attributes: scrubValue(
    withoutSensitiveKeys(span.attributes)
  ) as T['attributes']
})

// Sentry's v10 header denylist, plus the credentials the BFF and the API carry.
const DENIED_KEYS = [
  'forwarded',
  '-ip',
  'remote-',
  'via',
  '-user',
  ...SENSITIVE_HEADERS
]

// SDK 11 collects every category unless told otherwise; this keeps only what debugging needs.
const DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: { deny: DENIED_KEYS },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  stackFrameVariables: false
}

/** The `Sentry.init` options every Folio runtime shares: minimal data collection, and every event and span scrubbed. */
export const sentryOptions = ({
  dsn,
  environment,
  release,
  tracesSampleRate
}: SentryRuntimeConfig) => ({
  dsn,
  environment,
  release,
  tracesSampleRate,
  dataCollection: DATA_COLLECTION,
  beforeSend: scrubEvent,
  beforeSendSpan: scrubSpan
})

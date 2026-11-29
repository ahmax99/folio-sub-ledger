import { describe, expect, it } from 'vite-plus/test'

import { scrubEvent, scrubSpan, sentryOptions } from '../sentry.js'

const sampleEvent = () => ({
  event_id: '9f3a8b7c6d5e4f3a2b1c9d8e7f6a5b4c',
  release: 'v1.4.2',
  message: 'Import failed for jane.doe@example.com',
  exception: {
    values: [
      {
        type: 'Error',
        value:
          'No lots for 0x52908400098527886E0F7030069857D2E4169EE7 or bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq or 7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV',
        stacktrace: {
          frames: [
            {
              filename: '/app/dist/index.js',
              function: 'importLots',
              vars: { ownerEmail: 'owner@firm.co.uk' }
            }
          ]
        }
      }
    ]
  },
  breadcrumbs: [
    { message: 'GET /api/v1/users?email=owner@firm.co.uk', category: 'http' }
  ],
  user: { id: 'member-1', ip_address: '203.0.113.7' },
  contexts: {
    trace: {
      trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
      span_id: '00f067aa0ba902b7'
    }
  },
  request: {
    url: 'https://folio.example.com/api/v1/users',
    method: 'PUT',
    headers: {
      Authorization: 'Bearer eyJhbGciOi',
      Cookie: 'auth_session=abc',
      'x-id-token': 'eyJraWQiOi',
      'Content-Type': 'application/json'
    },
    cookies: { auth_session: 'abc' },
    data: { name: 'Jane Doe', email: 'jane.doe@example.com' }
  }
})

describe('scrubEvent', () => {
  it('strips credential headers, cookies and the request body', () => {
    const { request } = scrubEvent(sampleEvent())

    expect(request).toEqual({
      url: 'https://folio.example.com/api/v1/users',
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' }
    })
  })

  it('redacts email and wallet addresses wherever they appear', () => {
    const event = scrubEvent(sampleEvent())
    const serialized = JSON.stringify(event)

    expect(serialized).not.toMatch(/@example\.com|@firm\.co\.uk/)
    expect(serialized).not.toContain(
      '0x52908400098527886E0F7030069857D2E4169EE7'
    )
    expect(serialized).not.toContain(
      'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'
    )
    expect(serialized).not.toContain(
      '7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV'
    )
    expect(event.message).toBe('Import failed for [Filtered]')
  })

  it('keeps ids, the release and stack frame locations intact', () => {
    const event = scrubEvent(sampleEvent())
    const [frame] = event.exception.values[0]?.stacktrace.frames ?? []

    expect(event.event_id).toBe('9f3a8b7c6d5e4f3a2b1c9d8e7f6a5b4c')
    expect(event.release).toBe('v1.4.2')
    expect(event.contexts.trace).toEqual(sampleEvent().contexts.trace)
    expect(frame).toMatchObject({
      filename: '/app/dist/index.js',
      function: 'importLots'
    })
  })

  it('redacts personal data held in stack frame variables', () => {
    const [frame] =
      scrubEvent(sampleEvent()).exception.values[0]?.stacktrace.frames ?? []

    expect(frame?.vars).toEqual({ ownerEmail: '[Filtered]' })
  })

  it("drops the user's IP address", () => {
    expect(scrubEvent(sampleEvent()).user).toEqual({ id: 'member-1' })
  })
})

describe('scrubSpan', () => {
  const sampleSpan = () => ({
    span_id: '00f067aa0ba902b7',
    is_segment: true,
    name: 'GET /api/v1/users?email=owner@firm.co.uk',
    attributes: {
      'sentry.op': 'http.server',
      'url.full':
        'https://folio.example.com/lots/0x52908400098527886E0F7030069857D2E4169EE7',
      'http.request.header.authorization': 'Bearer eyJhbGciOi',
      'http.request.header.cookie': 'auth_session=abc',
      'http.request.header.x-id-token': 'eyJraWQiOi',
      'http.response.status_code': 200
    }
  })

  it('redacts email and wallet addresses in the name and attributes', () => {
    const span = scrubSpan(sampleSpan())

    expect(span.name).toBe('GET /api/v1/users?email=[Filtered]')
    expect(span.attributes['url.full']).toBe(
      'https://folio.example.com/lots/[Filtered]'
    )
  })

  it('drops credential header attributes and keeps the rest', () => {
    expect(scrubSpan(sampleSpan()).attributes).toEqual({
      'sentry.op': 'http.server',
      'url.full': 'https://folio.example.com/lots/[Filtered]',
      'http.response.status_code': 200
    })
  })

  it('keeps the span id and segment flag', () => {
    expect(scrubSpan(sampleSpan())).toMatchObject({
      span_id: '00f067aa0ba902b7',
      is_segment: true
    })
  })
})

describe('sentryOptions', () => {
  const options = sentryOptions({
    dsn: 'https://public@sentry.example.com/1',
    environment: 'dev',
    release: 'abc123',
    tracesSampleRate: 0.1
  })

  it('passes the runtime config through and scrubs every event and span', () => {
    expect(options).toMatchObject({
      dsn: 'https://public@sentry.example.com/1',
      environment: 'dev',
      release: 'abc123',
      tracesSampleRate: 0.1,
      beforeSend: scrubEvent,
      beforeSendSpan: scrubSpan
    })
  })

  // SDK 11 dropped sendDefaultPii and collects every category by default.
  it('turns off every personal-data collection category', () => {
    expect(options.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false }
    })
  })

  it('denies the credential headers', () => {
    expect(options.dataCollection.httpHeaders.deny).toEqual(
      expect.arrayContaining(['authorization', 'cookie', 'x-id-token'])
    )
  })

  it('sets no option SDK 11 ignores', () => {
    expect(options).not.toHaveProperty('sendDefaultPii')
    expect(options).not.toHaveProperty('beforeSendTransaction')
  })
})

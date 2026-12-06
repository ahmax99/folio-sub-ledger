const ACCEPT_PATH = '/invitations/accept'

interface Breadcrumb {
  data?: Record<string, unknown>
}

interface SentryEvent {
  request?: { url?: string }
  transaction?: string
  breadcrumbs?: Breadcrumb[]
}

// The invitation link carries its secret in the fragment of /invitations/accept.
export const scrubInvitationToken = (url: string) => {
  const [base = url, fragment] = url.split('#', 2)

  return fragment !== undefined && base.includes(ACCEPT_PATH) ? base : url
}

const BREADCRUMB_URL_KEYS = ['url', 'from', 'to'] as const

export const scrubBreadcrumb = <T extends Breadcrumb>(breadcrumb: T) => {
  const { data } = breadcrumb
  if (!data) return breadcrumb
  for (const key of BREADCRUMB_URL_KEYS) {
    const value = data[key]
    if (typeof value === 'string') data[key] = scrubInvitationToken(value)
  }

  return breadcrumb
}

export const scrubSentryEvent = <T extends SentryEvent>(event: T) => {
  if (event.request?.url)
    event.request.url = scrubInvitationToken(event.request.url)
  if (event.transaction)
    event.transaction = scrubInvitationToken(event.transaction)
  event.breadcrumbs?.forEach(scrubBreadcrumb)

  return event
}

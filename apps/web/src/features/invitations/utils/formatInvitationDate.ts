const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
})

// "5 Dec 2026": the design's D Mon YYYY, the same on the server and in the browser.
export const formatInvitationDate = (iso: string) => DATE.format(new Date(iso))

// Word for word from the specs' Design sections; it defines a portfolio as one client's books.
export const PORTFOLIO_COPY = {
  title: 'Portfolios',
  emptyTitle: 'No portfolios yet',
  emptyBody:
    "Portfolios are one per client (one taxpayer or entity), such as a person, a company or a trust. A portfolio is that client's books, not a group of wallets, so a person and their company are two portfolios.",
  newPortfolio: 'New portfolio',
  dialogTitle: 'New portfolio',
  dialogDescription:
    'Create one portfolio per client (one taxpayer or entity).',
  nameLabel: 'Portfolio name',
  namePlaceholder: 'e.g. Rowan Street Dental LLC',
  nameHelp: "Usually the client's legal name.",
  cancel: 'Cancel',
  submit: 'Create portfolio',
  createFailed:
    "We couldn't create this portfolio. Check your connection and try again.",
  back: 'Back to Portfolios',
  rename: 'Rename portfolio',
  renameDescription:
    'Only the name changes. Everything in the portfolio stays the same.',
  renameSubmit: 'Save name',
  renameFailed:
    "We couldn't rename this portfolio. Check your connection and try again.",
  noSourcesTitle: 'No sources yet'
} as const

export const clientOf = (firmName: string) => `Client of ${firmName}`

export const noSourcesBody = (portfolioName: string) =>
  `A source is a wallet or exchange account that belongs to this client. ${portfolioName} has none, because adding sources isn't available in Folio yet.`

export const currentNameLine = (name: string) => `Current name: ${name}`

export const portfolioNoun = (count: number) =>
  count === 1 ? 'portfolio' : 'portfolios'

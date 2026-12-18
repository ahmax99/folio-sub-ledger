// Word for word from the spec's Design section; it defines a portfolio as one client's books.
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
  submit: 'Create portfolio'
} as const

export const portfolioCount = (count: number) =>
  count === 1 ? '1 portfolio' : `${count} portfolios`

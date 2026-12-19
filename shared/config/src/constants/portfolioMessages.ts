// Fixed text only: a portfolio name may be a client's personal name, so no message echoes it.
export const PORTFOLIO_MESSAGES = {
  nameRequired: 'Enter a portfolio name.',
  nameTooLong: 'Enter a portfolio name of at most 120 characters.',
  nameTaken: 'Your firm already has a portfolio with this name.',
  notFound: 'Portfolio not found',
  cannotCreate: 'Cannot create portfolios',
  cannotList: 'Cannot list portfolios',
  cannotRename: 'Cannot rename portfolios'
} as const

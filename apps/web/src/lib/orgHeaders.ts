import { ORG_ID_HEADER } from '@shared/config'

// Per-call headers are merged before the beforeRequest hooks run, so SigV4 signs this one too.
export const orgHeaders = (orgId: string) => ({ [ORG_ID_HEADER]: orgId })

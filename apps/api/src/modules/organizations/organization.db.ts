import { type Organization, AppError } from '@shared/config'
import { type Prisma, prisma } from '@shared/neon'
import type { ResultAsync } from 'neverthrow'

import { catchAsyncError } from '@/error/utils/catchError.js'
import { queryTiming, timeTransaction } from '@/lib/queryTiming.js'
import type { AuthUser } from '@/modules/auth/auth.plugin.js'

type OrganizationScope =
  | { orgId: Organization['id'] }
  | { cognitoSub: AuthUser['cognitoSub'] }
  // Firm setup only: also sees the caller's own rows in other firms.
  | { orgId: Organization['id']; cognitoSub: AuthUser['cognitoSub'] }

export interface OrganizationDb {
  run: <T>(
    query: (tx: Prisma.TransactionClient) => Promise<T>
  ) => ResultAsync<T, AppError>
}

// Lazy: the prisma singleton throws until loadSecrets() has run.
let timedClient: ReturnType<typeof extendClient> | undefined
const extendClient = () => prisma.$extends(queryTiming)
const client = () => (timedClient ??= extendClient())

export const organizationDb = (scope: OrganizationScope) => ({
  run: <T>(query: (tx: Prisma.TransactionClient) => Promise<T>) =>
    catchAsyncError(
      timeTransaction(() =>
        client().$transaction(
          async (tx) => {
            await tx.$executeRaw`SELECT
              set_config('role', 'folio_app', true),
              set_config('app.org_id', ${'orgId' in scope ? scope.orgId : ''}, true),
              set_config('app.cognito_sub', ${'cognitoSub' in scope ? scope.cognitoSub : ''}, true)`

            // A query-only extension keeps the model API, but Prisma types the extended client as a distinct type.
            return query(tx as Prisma.TransactionClient)
          },
          { maxWait: 10_000 }
        )
      )
    )
})

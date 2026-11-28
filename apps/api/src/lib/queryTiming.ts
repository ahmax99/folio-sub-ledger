import { elapsedMs } from '@shared/config'
import { Prisma } from '@shared/neon'

import { emitMetrics } from '@/config/metrics.js'

const record = (start: number, operation: string, model?: string) => {
  const durationMs = elapsedMs(start)

  emitMetrics(
    { dbOperationDuration: durationMs },
    {
      'db.operation.name': operation,
      ...(model && { 'db.collection.name': model }),
      durationMs
    }
  )
}

// Times model operations only: the arguments (filters, bind values) never leave this function.
// Raw SQL and connect time show up in the enclosing `transaction` record.
export const queryTiming = Prisma.defineExtension({
  name: 'query-timing',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const start = performance.now()
        try {
          return await query(args)
        } finally {
          record(start, operation, model)
        }
      }
    }
  }
})

// A transaction record covers the connect, the session setup and every query inside it.
export const timeTransaction = async <T>(work: () => Promise<T>) => {
  const start = performance.now()
  try {
    return await work()
  } finally {
    record(start, 'transaction')
  }
}

import { serializationAdapters } from '@/lib/serializationAdapters'

/**
 * The error a server function's caller gets in the browser. Start tries the adapters that `start.ts` registers
 * first, then the router's ShallowErrorPlugin, which keeps only the message.
 */
export const overServerFnWire = (error: Error) => {
  const adapter = serializationAdapters.find((candidate) =>
    candidate.test(error)
  )

  return adapter
    ? (adapter.fromSerializable(adapter.toSerializable(error)) as Error)
    : new Error(error.message)
}

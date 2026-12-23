import type { AnySerializationAdapter } from '@tanstack/react-router'

import { serializationAdapters } from '@/lib/serializationAdapters'

const adapters: ReadonlyArray<AnySerializationAdapter> = serializationAdapters

/**
 * The error a server function's caller gets in the browser. Start tries the adapters that `start.ts` registers
 * first, then the router's ShallowErrorPlugin, which keeps only the message.
 */
export const overServerFnWire = (error: Error) => {
  const adapter = adapters.find((candidate) => candidate.test(error))

  return adapter
    ? (adapter.fromSerializable(adapter.toSerializable(error)) as Error)
    : new Error(error.message)
}

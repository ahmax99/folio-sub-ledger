import type { AnySerializationAdapter } from '@tanstack/react-router'

import { serializationAdapters } from '@/lib/serializationAdapters'

const adapters: ReadonlyArray<AnySerializationAdapter> = serializationAdapters

export const overServerFnWire = (error: Error) => {
  const adapter = adapters.find((candidate) => candidate.test(error))

  return adapter
    ? (adapter.fromSerializable(adapter.toSerializable(error)) as Error)
    : new Error(error.message)
}

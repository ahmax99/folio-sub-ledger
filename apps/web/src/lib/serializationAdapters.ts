import type { AnySerializationAdapter } from '@tanstack/react-router'

import { appErrorAdapter } from '@/features/error/lib/appErrorAdapter'

// Its own module so tests can read what start.ts registers without loading the server middleware.
export const serializationAdapters: ReadonlyArray<AnySerializationAdapter> = [
  appErrorAdapter
]

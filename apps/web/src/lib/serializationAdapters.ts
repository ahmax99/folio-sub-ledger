import { appErrorAdapter } from '@/features/error/lib/appErrorAdapter'

// Its own module so tests can read what start.ts registers without loading the server middleware. No type
// annotation: Start types every server function's return from this list's exact adapter types.
export const serializationAdapters = [appErrorAdapter]

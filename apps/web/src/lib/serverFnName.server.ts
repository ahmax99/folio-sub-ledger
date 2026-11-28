import { AsyncLocalStorage } from 'node:async_hooks'

export interface ServerFnHolder {
  name?: string
}

const store = new AsyncLocalStorage<ServerFnHolder>()

// Request side: Start gives a request middleware no server function name, so it reads it from the holder afterwards.
export const runWithServerFnHolder = <T>(
  holder: ServerFnHolder,
  work: () => T
) => store.run(holder, work)

// Function side: the outermost call wins, and a call outside any request has nowhere to write.
export const noteServerFn = (name: string) => {
  const holder = store.getStore()
  if (holder) holder.name ??= name
}

import * as streams from 'node:stream/web'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vite-plus/test'

// A VM pool's jsdom context lacks Node's web-stream globals.
for (const [name, value] of Object.entries(streams)) {
  if (!(name in globalThis)) Object.assign(globalThis, { [name]: value })
}

afterEach(cleanup)

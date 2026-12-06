/// <reference types="bun" />

import { sentryBunPlugin } from '@sentry/bun/plugin'

// Bun can't instrument modules at runtime, so Sentry's plugin adds the Neon and AWS SDK hooks at build time.
const result = await Bun.build({
  entrypoints: ['./src/index.ts'],
  outdir: './dist',
  target: 'node',
  format: 'esm',
  env: 'disable',
  plugins: [
    sentryBunPlugin({
      // The bundle isn't minified, and SENTRY_RELEASE reaches Sentry.init at runtime, so nothing is uploaded.
      sourcemaps: { disable: true },
      release: { create: false, inject: false },
      telemetry: false
    })
  ]
})

if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}

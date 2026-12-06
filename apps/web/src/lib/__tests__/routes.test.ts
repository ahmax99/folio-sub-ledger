import { describe, expect, it } from 'vite-plus/test'

import { SERVER_ROUTES } from '@/lib/routes'

const routePath = (file: string) =>
  file
    .replace('/src/routes', '')
    .replace(/\.ts$/, '')
    .replace(/\/index$/, '')

describe('SERVER_ROUTES', () => {
  it('lists every file under src/routes/api', () => {
    const files = Object.keys(import.meta.glob('/src/routes/api/**/*.ts'))

    expect(files.map(routePath).sort()).toEqual(
      Object.values(SERVER_ROUTES).sort()
    )
  })
})

import { beforeEach, vi } from 'vite-plus/test'

import { clearEmf, withEmfCapture } from '@/test/emf'

vi.mock('@tanstack/react-start/server-only', () => ({}))

// Every test writes EMF lines to a buffer instead of stdout.
vi.mock('@/config/metrics.server', async (importOriginal) =>
  withEmfCapture(await importOriginal())
)

beforeEach(clearEmf)

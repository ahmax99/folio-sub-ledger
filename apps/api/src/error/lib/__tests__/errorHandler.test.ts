import { ERROR_DEFINITIONS } from '@shared/config'
import { Elysia } from 'elysia'
import { describe, expect, it, vi } from 'vite-plus/test'

import { errorHandler } from '@/error/lib/errorHandler.js'
import { captureError } from '@/error/utils/captureError.js'
import { catchAsyncError } from '@/error/utils/catchError.js'
import { handleApiError } from '@/error/utils/handleApiError.js'

const leak = 'refused Jane Doe -> Jane Smith'

const app = new Elysia()
  .use(errorHandler)
  .get('/thrown', () => {
    throw new Error(leak)
  })
  .get('/rejected', () =>
    handleApiError(catchAsyncError(Promise.reject(new Error(leak))))
  )

describe('errorHandler for an unexpected error', () => {
  it.each(['/thrown', '/rejected'])(
    '%s returns 500 with the generic message and reports the original to Sentry',
    async (path) => {
      const res = await app.handle(new Request(`http://localhost${path}`))

      expect(res.status).toBe(500)
      const text = await res.text()
      expect(text).not.toContain('Jane')
      expect(JSON.parse(text)).toEqual({
        error: { message: ERROR_DEFINITIONS.INTERNAL_ERROR.message }
      })
      expect(vi.mocked(captureError)).toHaveBeenCalledWith(
        expect.objectContaining({ cause: new Error(leak) })
      )
    }
  )
})

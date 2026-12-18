import { isNotFound } from '@tanstack/react-router'

import type { FirmSummary } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import { loadAt, testFirm as firm } from '@/test/router'

import { Route as ChooserRoute } from '../_authorized/firms/index'

const FOREIGN = '0193a000-0000-7000-8000-0000000000ee'

describe('firm routes', () => {
  it('/firms with one firm redirects to that firm', () => {
    const beforeLoad = ChooserRoute.options.beforeLoad as (args: {
      context: { firms: FirmSummary[] }
    }) => void

    expect(() => beforeLoad({ context: { firms: [firm] } })).toThrow(
      expect.objectContaining({
        options: expect.objectContaining({
          to: '/firms/$orgId',
          params: { orgId: firm.id }
        })
      })
    )
  })

  it('/firms with several firms stays on the chooser', async () => {
    const { router } = await loadAt('/firms', {
      firms: [firm, { id: FOREIGN, name: 'Bolt', role: 'ANALYST' }]
    })

    expect(router.state.location.pathname).toBe('/firms')
  })

  it.each([FOREIGN, 'not-a-uuid'])(
    "/firms/%s, not one of the caller's firms, renders not-found",
    async (orgId) => {
      const { router } = await loadAt(`/firms/${orgId}/members`)

      const { matches } = router.state
      expect(matches.some(({ error }) => isNotFound(error))).toBe(true)
      // The firm page's loader never ran, so nothing about the firm was fetched.
      expect(matches.at(-1)?.status).not.toBe('success')
    }
  )
})

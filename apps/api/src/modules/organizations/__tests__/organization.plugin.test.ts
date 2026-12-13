import { MEMBER_MESSAGES } from '@shared/config'
import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it } from 'vite-plus/test'

import { userController } from '@/modules/users/user.controller.js'
import { addMembership, seedOwner, send } from '@/test/fixtures.js'

const me = (orgId?: string, headers?: Record<string, string>) =>
  send(userController, 'GET', '/users/me', {
    token: 'test-token',
    orgId,
    headers
  })

describe('organization macro: X-Org-Id', () => {
  it('missing X-Org-Id with two firms returns 400 firmRequired', async () => {
    await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    await addMembership(b.orgId, 'test-token', 'REVIEWER')

    const res = await me()

    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({
      error: { message: MEMBER_MESSAGES.firmRequired }
    })
  })

  it('missing X-Org-Id with one firm resolves it', async () => {
    const a = await seedOwner('test-token', 'Firm A')

    const res = await me()

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ orgId: a.orgId })
  })

  it('X-Org-Id picks that firm row', async () => {
    await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const row = await addMembership(b.orgId, 'test-token', 'REVIEWER')

    const res = await me(b.orgId)

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      id: row.id,
      orgId: b.orgId,
      role: 'REVIEWER'
    })
  })

  it('X-Org-Id of a firm the caller is not in returns 404, identical to an unknown uuid', async () => {
    await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')

    const foreign = await me(b.orgId)
    const unknown = await me(uuidv7())

    expect(foreign.status).toBe(404)
    expect(unknown.status).toBe(404)
    expect(await foreign.text()).toBe(await unknown.text())
  })

  it('a malformed X-Org-Id returns 400', async () => {
    await seedOwner('test-token', 'Firm A')

    const res = await me('firm-a')

    expect(res.status).toBe(400)
  })
})

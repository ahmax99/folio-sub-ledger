import { describe, expect, it } from 'vite-plus/test'

import { OrganizationModel } from '../organization.model.js'

describe('OrganizationModel', () => {
  it('orgIdParams rejects a non-uuid orgId', () => {
    expect(
      OrganizationModel.orgIdParams.safeParse({ orgId: 'firm-a' }).success
    ).toBe(false)
  })

  it('firmSwitchBody accepts fromOrgId null', () => {
    expect(
      OrganizationModel.firmSwitchBody.safeParse({ fromOrgId: null }).success
    ).toBe(true)
  })

  it('firmList keeps each firm’s id, name and role', () => {
    const firm = {
      id: '0193a000-0000-7000-8000-000000000001',
      name: 'Acme',
      role: 'OWNER'
    }

    expect(OrganizationModel.firmList.parse([firm])).toEqual([firm])
  })
})

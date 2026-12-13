import { OrganizationModel, UserModel } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import type { fetchMembers, removeMember } from '../organization.functions'

// Never called: the @ts-expect-error lines fail `vp check` if orgId becomes optional.
export const missingOrgIdFailsTypeCheck = (
  fetch: typeof fetchMembers,
  remove: typeof removeMember
) => {
  // @ts-expect-error orgId is required
  void fetch({ data: {} })
  // @ts-expect-error orgId is required
  void remove({ data: { id: '0193a000-0000-7000-8000-000000000001' } })
}

describe('organization server function input', () => {
  it('rejects a call without an orgId', () => {
    const removeInput = UserModel.userIdParams.extend(
      OrganizationModel.orgIdParams.shape
    )

    expect(
      removeInput.safeParse({ id: '0193a000-0000-7000-8000-000000000001' })
        .success
    ).toBe(false)
  })
})

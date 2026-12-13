import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import type { FirmSwitchBody, OrgIdParams } from '@shared/config'

import { PROTECTED_ROUTES } from '@/lib/routes'

import { firmQueryKey } from '../lib/queries'
import { recordFirmSwitch } from '../organization.functions'

// The switch is audited before the other firm opens; fromOrgId is null from the chooser.
export const useFirmSwitch = (fromOrgId: FirmSwitchBody['fromOrgId']) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (orgId: OrgIdParams['orgId']) =>
      recordFirmSwitch({ data: { orgId, fromOrgId } }),
    // Data cached from an earlier visit may be out of date: members or the caller's role can change meanwhile.
    onSuccess: async (_result, orgId) => {
      await queryClient.invalidateQueries({ queryKey: firmQueryKey(orgId) })
      await navigate({ to: PROTECTED_ROUTES.FIRM_HOME, params: { orgId } })
    }
  })
}

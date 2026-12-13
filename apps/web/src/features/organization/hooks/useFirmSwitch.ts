import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import type { FirmSwitchBody, OrgIdParams } from '@shared/config'

import { PROTECTED_ROUTES } from '@/lib/routes'

import { recordFirmSwitch } from '../organization.functions'

// The switch is audited before the other firm opens; fromOrgId is null from the chooser.
export const useFirmSwitch = (fromOrgId: FirmSwitchBody['fromOrgId']) => {
  const navigate = useNavigate()

  return useMutation({
    mutationFn: (orgId: OrgIdParams['orgId']) =>
      recordFirmSwitch({ data: { orgId, fromOrgId } }),
    onSuccess: (_result, orgId) =>
      navigate({ to: PROTECTED_ROUTES.FIRM_HOME, params: { orgId } })
  })
}

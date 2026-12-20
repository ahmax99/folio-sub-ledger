import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import type { FirmSwitchBody, OrgIdParams } from '@shared/config'
import { toast } from 'sonner'

import { showError } from '@/features/error/lib/showError'
import { mapToAppError } from '@/lib/mapToAppError'
import { PROTECTED_ROUTES } from '@/lib/routes'

import { firmQueryKey } from '../lib/queries'
import { recordFirmSwitch } from '../organization.functions'

const SWITCH_FAILED =
  "We couldn't open that firm. Check your connection and try again."

// The switch is audited before the other firm opens; fromOrgId is null from the chooser.
export const useFirmSwitch = (fromOrgId: FirmSwitchBody['fromOrgId']) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useMutation({
    // Offline, fail at once: the default pauses the switch and moves the user on reconnect.
    networkMode: 'always',
    meta: { inlineError: true },
    mutationFn: (orgId: OrgIdParams['orgId']) =>
      recordFirmSwitch({ data: { orgId, fromOrgId } }),
    // Data cached from an earlier visit may be out of date: members or the caller's role can change meanwhile.
    onSuccess: async (_result, orgId) => {
      await queryClient.invalidateQueries({ queryKey: firmQueryKey(orgId) })
      await navigate({ to: PROTECTED_ROUTES.FIRM_HOME, params: { orgId } })
    },
    // A toast, not the error screen: the user stays in this firm and keeps what is on the page.
    onError: (error) => {
      const appError = mapToAppError(error)
      if (appError.code === 'INTERNAL_ERROR') toast.error(SWITCH_FAILED)
      else showError(appError)
    }
  })
}

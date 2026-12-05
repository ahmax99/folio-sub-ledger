import type { InvitableRole } from '@shared/config'

import { ROLE_LABELS } from '@/features/organization/constants/role'

export const INVITABLE_ROLE_OPTIONS: {
  value: InvitableRole
  label: string
  description: string
}[] = [
  {
    value: 'ANALYST',
    label: ROLE_LABELS.ANALYST,
    description: 'Imports, classifies and reconciles client activity.'
  },
  {
    value: 'REVIEWER',
    label: ROLE_LABELS.REVIEWER,
    description: "Reviews and approves the Analyst's work."
  }
]

import { z } from 'zod'

const role = z.enum(['OWNER', 'ANALYST', 'REVIEWER'])
const orgId = z.uuid()
const firmSummary = z.object({ id: orgId, name: z.string(), role })

export const OrganizationModel = {
  role,
  orgId,
  orgIdParams: z.object({ orgId }),
  firmSummary,
  firmList: z.array(firmSummary),
  firmSwitchBody: z.object({ fromOrgId: orgId.nullable() }),
  organization: z.object({
    id: z.uuid(),
    name: z.string()
  }),
  setupOrganizationBody: z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Firm name is required')
      .max(100, 'Firm name must be at most 100 characters')
  })
}

export type Role = z.infer<typeof OrganizationModel.role>
export type Organization = z.infer<typeof OrganizationModel.organization>
export type SetupOrganizationBody = z.infer<
  typeof OrganizationModel.setupOrganizationBody
>
export type OrgIdParams = z.infer<typeof OrganizationModel.orgIdParams>
export type FirmSummary = z.infer<typeof OrganizationModel.firmSummary>
export type FirmList = z.infer<typeof OrganizationModel.firmList>
export type FirmSwitchBody = z.infer<typeof OrganizationModel.firmSwitchBody>

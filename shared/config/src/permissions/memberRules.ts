import type { User } from '../schemas/user.model.js'

export type PermissionAction =
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'manage'
export type PermissionSubject =
  | 'Organization'
  | 'User'
  | 'Invitation'
  | 'Portfolio'

export interface MemberRule {
  action: PermissionAction | PermissionAction[]
  subject: PermissionSubject
  conditions: { id: string } | { orgId: string }
}

// Raw CASL rules for a firm member; each app builds its own ability from them.
export const memberRules = (
  member?: Pick<User, 'id' | 'orgId' | 'role'> | null
) => {
  if (!member) return []

  const rules: MemberRule[] = [
    {
      action: 'read',
      subject: 'Organization',
      conditions: { id: member.orgId }
    },
    { action: 'read', subject: 'User', conditions: { orgId: member.orgId } },
    {
      action: ['update', 'delete'],
      subject: 'User',
      conditions: { id: member.id }
    }
  ]

  // Practitioner work for Owners and Analysts; Reviewers get portfolio access in R5. No role deletes one.
  if (member.role !== 'REVIEWER')
    rules.push({
      action: ['create', 'read', 'update'],
      subject: 'Portfolio',
      conditions: { orgId: member.orgId }
    })

  // Owners keep every member rule and gain these (ADR 2026-11-21-owners-get-analyst-abilities).
  if (member.role === 'OWNER')
    rules.push(
      {
        action: 'update',
        subject: 'Organization',
        conditions: { id: member.orgId }
      },
      {
        action: 'manage',
        subject: 'User',
        conditions: { orgId: member.orgId }
      },
      {
        action: 'manage',
        subject: 'Invitation',
        conditions: { orgId: member.orgId }
      }
    )

  return rules
}

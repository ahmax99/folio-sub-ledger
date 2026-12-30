import { ORG_ID_HEADER } from '@shared/config'
import { v7 as uuidv7 } from 'uuid'

import { createInvitationToken } from '@/modules/invitations/invitation.token.js'
import { ownerPrisma } from '@/test/db.js'
import { identities, type Token } from '@/test/identities.js'

const userOf = (token: Token) => {
  const { sub, email, name } = identities[token]

  return { cognitoSub: sub, email, name }
}

export const seedOwner = (
  token: Token = 'test-token',
  organizationName = 'Test Firm'
) =>
  ownerPrisma.user.create({
    data: {
      ...userOf(token),
      role: 'OWNER',
      organization: { create: { name: organizationName } }
    }
  })

export const addOwner = (orgId: string, token: Token = 'other-token') =>
  ownerPrisma.user.create({ data: { ...userOf(token), role: 'OWNER', orgId } })

export const addAnalyst = (orgId: string) =>
  ownerPrisma.user.create({
    data: { ...userOf('analyst-token'), role: 'ANALYST', orgId }
  })

export const addReviewer = (orgId: string) =>
  ownerPrisma.user.create({
    data: { ...userOf('reviewer-token'), role: 'REVIEWER', orgId }
  })

// A second firm's row for an identity that already has one (several firms per user).
export const addMembership = (
  orgId: string,
  token: Token,
  role: 'OWNER' | 'ANALYST' | 'REVIEWER'
) => ownerPrisma.user.create({ data: { ...userOf(token), role, orgId } })

// Bulk Analysts without a test identity, for list ordering and size tests.
export const addMembers = (
  orgId: string,
  rows: { name: string; email: string }[]
) =>
  ownerPrisma.user.createMany({
    data: rows.map((row) => ({
      ...row,
      cognitoSub: `seed-${uuidv7()}`,
      role: 'ANALYST' as const,
      orgId
    }))
  })

export const send = (
  app: { handle: (request: Request) => Promise<Response> },
  method: string,
  path: string,
  {
    token,
    body,
    orgId,
    headers
  }: {
    token?: Token | undefined
    body?: unknown
    orgId?: string | undefined
    headers?: Record<string, string> | undefined
  } = {}
) =>
  app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: `Bearer ${token}` }),
        ...(orgId && { [ORG_ID_HEADER]: orgId }),
        ...headers
      },
      ...(body !== undefined && { body: JSON.stringify(body) })
    })
  )

export const seedInvitation = async (
  orgId: string,
  {
    email = 'invitee@example.com',
    role = 'ANALYST',
    invitedByMemberId = null,
    status = 'PENDING',
    expiresAt = new Date(Date.now() + 60 * 60_000),
    createdAt
  }: {
    email?: string | null
    role?: 'ANALYST' | 'REVIEWER'
    invitedByMemberId?: string | null
    status?: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'REPLACED'
    expiresAt?: Date
    createdAt?: Date
  } = {}
) => {
  const { token, tokenHash } = createInvitationToken(orgId)
  const invitation = await ownerPrisma.invitation.create({
    data: {
      orgId,
      email,
      role,
      invitedByMemberId,
      status,
      expiresAt,
      ...(createdAt && { createdAt }),
      tokenHash
    }
  })

  return { invitation, token, tokenHash }
}

// The audit entries with this `msg` a test captured from a `logger.info` spy.
export const infoLines = (
  info: { mock: { calls: unknown[][] } },
  msg: string
) =>
  info.mock.calls
    .map(([line]) => line)
    .filter(
      (line): line is Record<string, unknown> =>
        typeof line === 'object' &&
        line !== null &&
        'msg' in line &&
        line.msg === msg
    )

// The access-change audit entries a test captured from a `logger.info` spy.
export const accessLines = (info: { mock: { calls: unknown[][] } }) =>
  infoLines(info, 'Member access changed')

export const seedPortfolio = (
  orgId: string,
  name: string,
  createdByMemberId: string | null = null
) => ownerPrisma.portfolio.create({ data: { orgId, name, createdByMemberId } })

export const seedPortfolioRename = (
  orgId: string,
  portfolioId: string,
  memberId: string,
  oldName = 'Old',
  newName = 'New'
) =>
  ownerPrisma.portfolioRename.create({
    data: { orgId, portfolioId, memberId, oldName, newName }
  })

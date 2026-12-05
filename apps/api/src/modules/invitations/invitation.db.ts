import { type Prisma, prisma } from '@shared/neon'

import { catchAsyncError } from '@/error/utils/catchError.js'
import { hashesMatch } from '@/modules/invitations/invitation.token.js'

// Retention: an invitee email lives only while its invitation can still be accepted.
export const purgeExpiredEmails = (tx: Prisma.TransactionClient) =>
  tx.invitation.updateMany({
    where: {
      status: 'PENDING',
      expiresAt: { lte: new Date() },
      email: { not: null }
    },
    data: { email: null }
  })

const select = {
  id: true,
  orgId: true,
  email: true,
  role: true,
  status: true,
  expiresAt: true,
  tokenHash: true,
  invitedByMemberId: true,
  organization: { select: { name: true } }
} satisfies Prisma.InvitationSelect

interface NewUser {
  id: string
  cognitoSub: string
  email: string
  name: string
  role: 'ANALYST' | 'REVIEWER'
}

// Thrown inside the accept transaction only to roll it back; it never leaves this module.
class LostRace extends Error {}

const asTokenHolder = <T>(
  orgId: string,
  query: (tx: Prisma.TransactionClient) => Promise<T>
) =>
  prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT
        set_config('role', 'folio_invitee', true),
        set_config('app.org_id', ${orgId}, true)`
      return query(tx)
    },
    { maxWait: 10_000 }
  )

/**
 * The only database path for a caller who holds an invitation token but may have no firm.
 * It runs as folio_invitee, which Postgres limits to invitations, a users insert and the
 * firm's id and name, and it hands out no transaction. Import it only from invitation.service.ts.
 */
export const invitationTokenDb = (orgId: string) => ({
  // Read-only: the public lookup must not cost a write; callers reject expired rows themselves.
  findByTokenHash: (tokenHash: string) =>
    catchAsyncError(
      asTokenHolder(orgId, (tx) =>
        tx.invitation.findUnique({ where: { tokenHash }, select })
      )
    ).map((invitation) =>
      invitation && hashesMatch(invitation.tokenHash, tokenHash)
        ? invitation
        : null
    ),

  /** Returns 'accepted', 'already_member' (nothing written) or 'lost_race' (rolled back). */
  accept: ({
    invitationId,
    tokenHash,
    newUser
  }: {
    invitationId: string
    tokenHash: string
    newUser: NewUser
  }) =>
    catchAsyncError(
      asTokenHolder(orgId, async (tx) => {
        await purgeExpiredEmails(tx)
        const { count: inserted } = await tx.user.createMany({
          data: { ...newUser, orgId },
          skipDuplicates: true
        })
        if (inserted === 0) return 'already_member' as const

        const now = new Date()
        const { count: claimed } = await tx.invitation.updateMany({
          where: {
            id: invitationId,
            tokenHash,
            status: 'PENDING',
            expiresAt: { gt: now }
          },
          data: {
            status: 'ACCEPTED',
            acceptedAt: now,
            acceptedByUserId: newUser.id,
            email: null
          }
        })
        // Another accept or a revoke won: throwing rolls back the insert.
        if (claimed === 0) throw new LostRace()
        return 'accepted' as const
      }).catch((error: unknown) => {
        if (error instanceof LostRace) return 'lost_race' as const
        throw error
      })
    )
})

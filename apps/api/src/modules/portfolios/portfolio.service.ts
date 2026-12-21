import { accessibleBy } from '@casl/prisma'
import {
  type Portfolio,
  type PortfolioBody,
  type PortfolioIdParams,
  AppError,
  PORTFOLIO_MESSAGES
} from '@shared/config'
import { Prisma } from '@shared/neon'
import { errAsync, okAsync } from 'neverthrow'

import { logger } from '@/config/logger.js'
import { subject } from '@/lib/casl-prisma.js'
import { requireFound, requirePermission } from '@/lib/guards.js'
import type { Member } from '@/modules/auth/permission.js'
import type { OrgContext } from '@/modules/organizations/organization.plugin.js'

const select = {
  id: true,
  orgId: true,
  name: true,
  createdAt: true,
  updatedAt: true
} as const

type PortfolioRow = Prisma.PortfolioGetPayload<{ select: typeof select }>

const toPortfolio = ({ id, name, createdAt, updatedAt }: PortfolioRow) =>
  ({
    id,
    name,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString()
  }) satisfies Portfolio

const notFound = () => new AppError('NOT_FOUND', PORTFOLIO_MESSAGES.notFound)

const requireMember = (
  { member, ability }: OrgContext,
  action: 'create' | 'update',
  message: string
) =>
  member && ability.can(action, 'Portfolio')
    ? okAsync<Member, AppError>(member)
    : errAsync<Member, AppError>(new AppError('FORBIDDEN', message))

// The name index is the table's only unique key a caller can hit. Dropping the Prisma error keeps
// the client's name and the database text out of the response, the logs and Sentry.
const throwNameTaken = (error: unknown): never => {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  )
    throw new AppError('CONFLICT', PORTFOLIO_MESSAGES.nameTaken)
  throw error
}

// Firm row first, as member removal does (lockOrganization), so the two never deadlock; then the
// portfolio, before its name is read, so concurrent renames each record the name they replaced.
const lockForRename = async (
  tx: Prisma.TransactionClient,
  orgId: string,
  id: string
) => {
  await tx.$executeRaw`SELECT 1 FROM organizations WHERE id = ${orgId}::uuid FOR KEY SHARE`
  await tx.$executeRaw`SELECT 1 FROM portfolios WHERE id = ${id}::uuid FOR NO KEY UPDATE`
}

// A database error can quote the row, and both names are client data: only the Prisma code goes on.
const throwRecordNotSaved = (error: unknown): never => {
  const code =
    error instanceof Prisma.PrismaClientKnownRequestError
      ? error.code
      : 'unknown'
  throw new AppError('INTERNAL_ERROR', undefined, undefined, {
    cause: new Error(`Portfolio rename record not saved: ${code}`)
  })
}

// Ids only, like the access-change log; a rename alone carries the names, in their own fields.
const logPortfolioChange = (
  member: Member,
  portfolio: PortfolioRow,
  names?: { oldName: string; newName: string }
) =>
  logger.info({
    msg: names ? 'Portfolio renamed' : 'Portfolio created',
    action: names ? 'rename' : 'create',
    actor: member.id,
    orgId: member.orgId,
    portfolioId: portfolio.id,
    ...names,
    at: new Date().toISOString()
  })

export const PortfolioService = {
  create: (input: PortfolioBody, ctx: OrgContext) =>
    requireMember(ctx, 'create', PORTFOLIO_MESSAGES.cannotCreate).andThen(
      (member) =>
        ctx.db
          .run((tx) =>
            tx.portfolio
              .create({
                data: {
                  orgId: member.orgId,
                  createdByMemberId: member.id,
                  name: input.name
                },
                select
              })
              .catch(throwNameTaken)
          )
          .andTee((row) => logPortfolioChange(member, row))
          .map(toPortfolio)
    ),

  list: (ctx: OrgContext) =>
    requirePermission(
      ctx.ability.can('read', 'Portfolio'),
      PORTFOLIO_MESSAGES.cannotList
    )
      .andThen(() =>
        ctx.db.run((tx) =>
          tx.portfolio.findMany({
            where: accessibleBy(ctx.ability, 'read').ofType('Portfolio'),
            select
          })
        )
      )
      // Sorted here: Prisma can't order by lower(name), and raw SQL would drop accessibleBy.
      .map((rows) =>
        rows
          .map(toPortfolio)
          .sort(
            (a, b) =>
              a.name.toLowerCase().localeCompare(b.name.toLowerCase()) ||
              a.id.localeCompare(b.id)
          )
      ),

  get: (id: PortfolioIdParams['id'], ctx: OrgContext) =>
    // No read rule (a Reviewer) gets the same 404 as a missing row; accessibleBy would throw a 403.
    ctx.ability.can('read', 'Portfolio')
      ? requireFound(
          ctx.db.run((tx) =>
            tx.portfolio.findFirst({
              where: {
                AND: [
                  accessibleBy(ctx.ability, 'read').ofType('Portfolio'),
                  { id }
                ]
              },
              select
            })
          ),
          PORTFOLIO_MESSAGES.notFound
        ).map(toPortfolio)
      : errAsync<Portfolio, AppError>(notFound()),

  rename: (
    id: PortfolioIdParams['id'],
    input: PortfolioBody,
    ctx: OrgContext
  ) =>
    requireMember(ctx, 'update', PORTFOLIO_MESSAGES.cannotRename).andThen(
      (member) =>
        ctx.db
          .run(async (tx) => {
            await lockForRename(tx, member.orgId, id)
            const row = await tx.portfolio.findFirst({
              where: {
                AND: [
                  accessibleBy(ctx.ability, 'update').ofType('Portfolio'),
                  { id }
                ]
              }
            })
            if (!row) return { outcome: 'not_found' as const }
            if (!ctx.ability.can('update', subject('Portfolio', row)))
              return { outcome: 'forbidden' as const }
            // Exact match: a case-only change is a change, and it is logged.
            if (row.name === input.name)
              return { outcome: 'unchanged' as const, row }

            const updated = await tx.portfolio
              .update({
                where: { id: row.id },
                data: { name: input.name },
                select
              })
              .catch(throwNameTaken)
            await tx.portfolioRename
              .create({
                data: {
                  orgId: member.orgId,
                  portfolioId: row.id,
                  memberId: member.id,
                  oldName: row.name,
                  newName: updated.name
                },
                select: { id: true }
              })
              .catch(throwRecordNotSaved)

            return {
              outcome: 'renamed' as const,
              oldName: row.name,
              row: updated
            }
          })
          .andThen((result) => {
            switch (result.outcome) {
              case 'not_found':
                return errAsync<PortfolioRow, AppError>(notFound())
              case 'forbidden':
                return errAsync<PortfolioRow, AppError>(
                  new AppError('FORBIDDEN', PORTFOLIO_MESSAGES.cannotRename)
                )
              case 'renamed':
                logPortfolioChange(member, result.row, {
                  oldName: result.oldName,
                  newName: result.row.name
                })

                return okAsync<PortfolioRow, AppError>(result.row)
              case 'unchanged':
                return okAsync<PortfolioRow, AppError>(result.row)
            }
          })
          .map(toPortfolio)
    )
}

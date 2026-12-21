import { Prisma, prisma } from '@shared/neon'
import { describe, expect, it } from 'vite-plus/test'

import { organizationDb } from '@/modules/organizations/organization.db.js'
import { userController } from '@/modules/users/user.controller.js'
import { ownerPrisma } from '@/test/db.js'
import {
  addAnalyst,
  addMembership,
  addOwner,
  seedOwner,
  seedPortfolio,
  seedPortfolioRename,
  send
} from '@/test/fixtures.js'

const asApp = <T>(
  orgId: string | null,
  query: (tx: Prisma.TransactionClient) => Promise<T>
) =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL ROLE folio_app')
    if (orgId)
      await tx.$executeRaw`SELECT set_config('app.org_id', ${orgId}, true)`

    return query(tx)
  })

describe('row-level security', () => {
  it('returns only the current firm rows to folio_app', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    await seedOwner('other-token', 'Firm B')

    const rows = await asApp(
      a.orgId,
      (tx) => tx.$queryRaw<{ org_id: string }[]>`SELECT org_id FROM users`
    )
    const orgs = await asApp(
      a.orgId,
      (tx) => tx.$queryRaw<{ id: string }[]>`SELECT id FROM organizations`
    )

    expect(rows).toEqual([{ org_id: a.orgId }])
    expect(orgs).toEqual([{ id: a.orgId }])
  })

  it('returns only the current firm invitations to folio_app', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    await ownerPrisma.invitation.createMany({
      data: [a, b].map(({ orgId }) => ({
        orgId,
        email: `invitee@${orgId}.example.com`,
        role: 'ANALYST' as const,
        tokenHash: `hash-${orgId}`,
        expiresAt: new Date(Date.now() + 60_000)
      }))
    })

    const rows = await asApp(
      a.orgId,
      (tx) => tx.$queryRaw<{ org_id: string }[]>`SELECT org_id FROM invitations`
    )

    expect(rows).toEqual([{ org_id: a.orgId }])
  })

  it('returns only the current firm portfolios to folio_app', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    await ownerPrisma.portfolio.createMany({
      data: [a, b].map(({ orgId }) => ({ orgId, name: 'Acme' }))
    })

    const rows = await asApp(
      a.orgId,
      (tx) => tx.$queryRaw<{ org_id: string }[]>`SELECT org_id FROM portfolios`
    )

    expect(rows).toEqual([{ org_id: a.orgId }])
  })

  it('returns no portfolio rows to folio_app when app.org_id is unset', async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    await ownerPrisma.portfolio.create({ data: { orgId, name: 'Acme' } })

    const rows = await asApp(
      null,
      (tx) => tx.$queryRaw<{ id: string }[]>`SELECT id FROM portfolios`
    )

    expect(rows).toEqual([])
  })

  it('rejects a portfolio insert into another firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')

    await expect(
      asApp(
        a.orgId,
        (tx) =>
          tx.$executeRaw`INSERT INTO portfolios (id, org_id, name, updated_at)
          VALUES (gen_random_uuid(), ${b.orgId}, 'Acme', now())`
      )
    ).rejects.toThrow()
    expect(
      await ownerPrisma.portfolio.count({ where: { orgId: b.orgId } })
    ).toBe(0)
  })

  it('returns no rows to folio_app when app.org_id is unset', async () => {
    await seedOwner('test-token', 'Firm A')

    const rows = await asApp(
      null,
      (tx) => tx.$queryRaw<{ id: string }[]>`SELECT id FROM users`
    )

    expect(rows).toEqual([])
  })

  it('rejects an insert into another firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')

    await expect(
      asApp(
        a.orgId,
        (tx) =>
          tx.$executeRaw`INSERT INTO users (id, org_id, role, cognito_sub, email, name, updated_at)
          VALUES (gen_random_uuid(), ${b.orgId}, 'ANALYST', 'x-sub', 'x@example.com', 'X', now())`
      )
    ).rejects.toThrow()
    expect(await ownerPrisma.user.count({ where: { orgId: b.orgId } })).toBe(1)
  })

  it('forces RLS on every table and gives folio_app no bypass', async () => {
    const tables = await prisma.$queryRaw<
      {
        relname: string
        relrowsecurity: boolean
        relforcerowsecurity: boolean
      }[]
    >`SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'`
    const [role] = await prisma.$queryRaw<
      { rolbypassrls: boolean; rolsuper: boolean }[]
    >`SELECT rolbypassrls, rolsuper FROM pg_roles WHERE rolname = 'folio_app'`

    expect(tables.length).toBeGreaterThan(0)
    for (const table of tables)
      expect(table).toMatchObject({
        relrowsecurity: true,
        relforcerowsecurity: true
      })
    expect(role).toEqual({ rolbypassrls: false, rolsuper: false })
  })
})

describe('portfolio_renames row-level security and privileges', () => {
  const seedRename = async (
    token: 'test-token' | 'other-token',
    firm: string
  ) => {
    const owner = await seedOwner(token, firm)
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')
    const record = await seedPortfolioRename(
      owner.orgId,
      portfolio.id,
      owner.id
    )

    return { owner, portfolio, record }
  }

  it('returns only the current firm rename records to folio_app', async () => {
    const a = await seedRename('test-token', 'Firm A')
    await seedRename('other-token', 'Firm B')

    const rows = await asApp(
      a.owner.orgId,
      (tx) =>
        tx.$queryRaw<{ org_id: string }[]>`SELECT org_id FROM portfolio_renames`
    )

    expect(rows).toEqual([{ org_id: a.owner.orgId }])
  })

  it('returns no rename records when app.org_id is unset', async () => {
    await seedRename('test-token', 'Firm A')

    const rows = await asApp(
      null,
      (tx) => tx.$queryRaw<{ id: string }[]>`SELECT id FROM portfolio_renames`
    )

    expect(rows).toEqual([])
  })

  it('rejects a rename record insert into another firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedRename('other-token', 'Firm B')

    await expect(
      asApp(a.orgId, (tx) =>
        tx.portfolioRename.create({
          data: {
            orgId: b.owner.orgId,
            portfolioId: b.portfolio.id,
            memberId: b.owner.id,
            oldName: 'Old',
            newName: 'New'
          },
          select: { id: true }
        })
      )
    ).rejects.toThrow(/row-level security/)
    expect(await ownerPrisma.portfolioRename.count()).toBe(1)
  })

  it.each([
    [
      'UPDATE',
      (id: string) =>
        Prisma.sql`UPDATE portfolio_renames SET new_name = 'X' WHERE id = ${id}::uuid`
    ],
    [
      'DELETE',
      (id: string) =>
        Prisma.sql`DELETE FROM portfolio_renames WHERE id = ${id}::uuid`
    ],
    ['TRUNCATE', () => Prisma.sql`TRUNCATE portfolio_renames`]
  ])(
    'refuses folio_app %s on portfolio_renames in its own firm',
    async (privilege, statement) => {
      const { owner, record } = await seedRename('test-token', 'Firm A')

      await expect(
        asApp(owner.orgId, (tx) => tx.$executeRaw(statement(record.id)))
      ).rejects.toThrow(/permission denied/)
      expect(
        await ownerPrisma.$queryRaw<{ granted: boolean }[]>`
        SELECT has_table_privilege('folio_app', 'portfolio_renames', ${privilege}) AS granted`
      ).toEqual([{ granted: false }])
      expect(
        await ownerPrisma.portfolioRename.findUniqueOrThrow({
          where: { id: record.id }
        })
      ).toEqual(record)
    }
  )

  it('refuses a rename record without a member', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')

    await expect(
      asApp(owner.orgId, (tx) =>
        tx.portfolioRename.create({
          data: {
            orgId: owner.orgId,
            portfolioId: portfolio.id,
            oldName: 'Old',
            newName: 'New'
          },
          select: { id: true }
        })
      )
    ).rejects.toThrow(/row-level security/)
  })

  it('folio_app can insert a record with RETURNING through Prisma create', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')

    await expect(
      asApp(owner.orgId, (tx) =>
        tx.portfolioRename.create({
          data: {
            orgId: owner.orgId,
            portfolioId: portfolio.id,
            memberId: owner.id,
            oldName: 'Old',
            newName: 'New'
          },
          select: { id: true }
        })
      )
    ).resolves.toEqual({ id: expect.any(String) })
  })

  it('folio_app cannot delete a portfolio that has rename records, and both stay', async () => {
    const { owner, portfolio } = await seedRename('test-token', 'Firm A')

    await expect(
      asApp(owner.orgId, (tx) =>
        tx.portfolio.delete({ where: { id: portfolio.id } })
      )
    ).rejects.toThrow()
    expect(await ownerPrisma.portfolio.count()).toBe(1)
    expect(await ownerPrisma.portfolioRename.count()).toBe(1)
  })

  it('folio_app deletes a firm that has rename records', async () => {
    const { owner } = await seedRename('test-token', 'Firm A')

    await asApp(owner.orgId, (tx) =>
      tx.organization.delete({ where: { id: owner.orgId } })
    )

    expect(await ownerPrisma.portfolioRename.count()).toBe(0)
  })

  it("folio_app cannot change a renamed portfolio's id", async () => {
    const { owner, portfolio } = await seedRename('test-token', 'Firm A')

    await expect(
      asApp(
        owner.orgId,
        (tx) =>
          tx.$executeRaw`UPDATE portfolios SET id = gen_random_uuid() WHERE id = ${portfolio.id}::uuid`
      )
    ).rejects.toThrow()
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toBeDefined()
  })
})

describe('organization table ids', () => {
  it('stores ids and org ids as native uuid', async () => {
    const columns = await ownerPrisma.$queryRaw<
      { table_name: string; column_name: string; data_type: string }[]
    >`SELECT table_name, column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name IN ('id', 'org_id')
        AND table_name <> '_prisma_migrations'
      ORDER BY table_name, column_name`

    expect(columns.length).toBeGreaterThan(0)
    for (const column of columns) expect(column.data_type).toBe('uuid')
  })

  it('generates version 7 ids', async () => {
    const { id, orgId } = await seedOwner()

    expect(id[14]).toBe('7')
    expect(orgId[14]).toBe('7')
  })
})

describe('organizationDb', () => {
  it('scopes queries to the given firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    await seedOwner('other-token', 'Firm B')

    const users = await organizationDb({ orgId: a.orgId }).run((tx) =>
      tx.user.findMany()
    )

    expect(users._unsafeUnwrap().map(({ orgId }) => orgId)).toEqual([a.orgId])
  })

  it('finds only the caller own user by cognitoSub before the firm is known', async () => {
    await seedOwner('test-token', 'Firm A')
    await seedOwner('other-token', 'Firm B')

    const users = await organizationDb({ cognitoSub: 'other-sub' }).run((tx) =>
      tx.user.findMany()
    )

    expect(users._unsafeUnwrap().map(({ cognitoSub }) => cognitoSub)).toEqual([
      'other-sub'
    ])
  })

  it('the database accepts the same cognito_sub in two firms and refuses it twice in one', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')

    await addOwner(b.orgId, 'test-token')

    await expect(addOwner(a.orgId, 'test-token')).rejects.toThrow()
    expect(
      await ownerPrisma.user.count({ where: { cognitoSub: 'test-sub' } })
    ).toBe(2)
  })

  it('organizationDb with orgId and cognitoSub sees the bound firm rows plus only the caller own rows elsewhere', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const c = await seedOwner('analyst-token', 'Firm C')
    await addOwner(c.orgId, 'test-token')

    const users = await organizationDb({
      orgId: b.orgId,
      cognitoSub: 'test-sub'
    }).run((tx) => tx.user.findMany({ select: { orgId: true } }))

    expect(
      users
        ._unsafeUnwrap()
        .map(({ orgId }) => orgId)
        .sort()
    ).toEqual([a.orgId, b.orgId, c.orgId].sort())
    expect(users._unsafeUnwrap()).toHaveLength(3)
  })

  it('leaves no organization setting on the connection afterwards', async () => {
    const a = await seedOwner('test-token', 'Firm A')

    await organizationDb({ orgId: a.orgId }).run((tx) => tx.user.findMany())
    const after = await prisma.$queryRaw<
      { org: string | null; role: string }[]
    >`SELECT coalesce(current_setting('app.org_id', true), '') AS org, current_user AS role`

    expect(after).toEqual([{ org: '', role: 'folio_runtime_a' }])
  })
})

const runtimeRoles = ['folio_runtime_a', 'folio_runtime_b']

describe('runtime login roles', () => {
  it('folio_runtime_a and folio_runtime_b can log in and are neither superuser nor BYPASSRLS', async () => {
    const roles = await ownerPrisma.$queryRaw<
      {
        rolname: string
        rolcanlogin: boolean
        rolsuper: boolean
        rolbypassrls: boolean
      }[]
    >`SELECT rolname, rolcanlogin, rolsuper, rolbypassrls FROM pg_roles
      WHERE rolname = ANY(${runtimeRoles}) ORDER BY rolname`
    const [session] = await prisma.$queryRaw<
      { user: string }[]
    >`SELECT session_user::text AS user`

    expect(roles).toEqual(
      runtimeRoles.map((rolname) => ({
        rolname,
        rolcanlogin: true,
        rolsuper: false,
        rolbypassrls: false
      }))
    )
    expect(session).toEqual({ user: 'folio_runtime_a' })
  })

  it('no role reachable from a runtime role through pg_auth_members is superuser or BYPASSRLS', async () => {
    const reachable = await ownerPrisma.$queryRaw<
      { rolname: string; rolsuper: boolean; rolbypassrls: boolean }[]
    >`WITH RECURSIVE reachable(oid) AS (
        SELECT oid FROM pg_roles WHERE rolname = ANY(${runtimeRoles})
        UNION
        SELECT m.roleid FROM pg_auth_members m JOIN reachable r ON m.member = r.oid
      )
      SELECT p.rolname::text, p.rolsuper, p.rolbypassrls
      FROM reachable r JOIN pg_roles p ON p.oid = r.oid
      WHERE p.rolsuper OR p.rolbypassrls`

    expect(reachable).toEqual([])
  })

  it('a runtime role holds no table privilege outside folio_app', async () => {
    const privileges = await ownerPrisma.$queryRaw<
      { role: string; table_name: string; privilege: string }[]
    >`SELECT r.role, t.table_name::text, p.privilege
      FROM unnest(${runtimeRoles}::text[]) AS r(role)
      CROSS JOIN information_schema.tables t
      CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p(privilege)
      WHERE t.table_schema = 'public'
        AND has_table_privilege(r.role, format('public.%I', t.table_name), p.privilege)`

    expect(privileges).toEqual([])
  })

  it('the prisma singleton cannot read users outside db.run', async () => {
    await seedOwner('test-token', 'Firm A')

    await expect(prisma.user.findMany()).rejects.toThrow(
      /permission denied for table users/
    )
  })

  it('organizationDb on the runtime connection returns only the bound firm rows', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    await seedOwner('other-token', 'Firm B')

    const result = await organizationDb({ orgId: a.orgId }).run(async (tx) => ({
      session: await tx.$queryRaw<
        { user: string }[]
      >`SELECT session_user::text AS user`,
      orgIds: (await tx.user.findMany()).map(({ orgId }) => orgId)
    }))

    expect(result._unsafeUnwrap()).toEqual({
      session: [{ user: 'folio_runtime_a' }],
      orgIds: [a.orgId]
    })
  })

  it('a runtime role cannot SET ROLE to the table owner', async () => {
    const [table] = await ownerPrisma.$queryRaw<
      { owner: string }[]
    >`SELECT tableowner::text AS owner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'users'`

    expect(table).toBeDefined()
    await expect(
      prisma.$executeRawUnsafe(`SET ROLE "${table?.owner}"`)
    ).rejects.toThrow(/permission denied to set role/)
  })
})

// One identity, OWNER in firm A and REVIEWER in firm B (docs/decisions/2026-12-05-several-firms-per-user.md).
describe('two-firm member', () => {
  const seedTwoFirms = async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    await addMembership(b.orgId, 'test-token', 'REVIEWER')
    const bAnalyst = await addAnalyst(b.orgId)

    return { a, b, bAnalyst }
  }

  it('with X-Org-Id A, GET /users lists only firm A members', async () => {
    const { a } = await seedTwoFirms()

    const res = await send(userController, 'GET', '/users', {
      token: 'test-token',
      orgId: a.orgId
    })

    expect(res.status).toBe(200)
    expect((await res.json()).map(({ id }: { id: string }) => id)).toEqual([
      a.id
    ])
  })

  it('with X-Org-Id B, changing a firm B member role returns 403 (firm A OWNER role is not applied)', async () => {
    const { b, bAnalyst } = await seedTwoFirms()

    const res = await send(
      userController,
      'PATCH',
      `/users/${bAnalyst.id}/role`,
      { token: 'test-token', orgId: b.orgId, body: { role: 'OWNER' } }
    )

    expect(res.status).toBe(403)
    expect(
      await ownerPrisma.user.findUniqueOrThrow({ where: { id: bAnalyst.id } })
    ).toMatchObject({ role: 'ANALYST' })
  })

  it('with X-Org-Id A, GET /users/:id of a firm B member returns 404', async () => {
    const { a, bAnalyst } = await seedTwoFirms()

    const res = await send(userController, 'GET', `/users/${bAnalyst.id}`, {
      token: 'test-token',
      orgId: a.orgId
    })

    expect(res.status).toBe(404)
  })
})

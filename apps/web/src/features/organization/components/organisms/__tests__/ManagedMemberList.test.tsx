import { useQuery } from '@tanstack/react-query'

import { type MemberList as Members, type Role, AppError } from '@shared/config'
import { MEMBER_MESSAGES } from '@shared/config'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { deleteUser } from '@/features/account/account.functions'
import { getUserPermissions } from '@/features/auth/lib/permission'
import { AbilityProvider } from '@/features/auth/providers/PermissionProvider'
import { renderWithProviders } from '@/test/render'
import { overServerFnWire } from '@/test/serverFnWire'

import { membersQueryOptions } from '../../../lib/queries'
import {
  changeMemberRole,
  fetchMembers,
  removeMember
} from '../../../organization.functions'
import { ManagedMemberList } from '../ManagedMemberList'

vi.mock('../../../organization.functions', () => ({
  changeMemberRole: vi.fn(),
  removeMember: vi.fn(),
  fetchMembers: vi.fn()
}))
vi.mock(
  '@/features/account/account.functions',
  () => import('@/test/mocks/accountFunctions')
)
vi.mock('@/features/auth/auth.functions', () => ({
  fetchSessionState: vi.fn()
}))

const ORG = '0193a000-0000-7000-8000-0000000000ff'
const owner = {
  id: '0193a000-0000-7000-8000-000000000001',
  name: 'Jane Doe',
  email: 'jane@acme.test',
  role: 'OWNER' as const
}
const analyst = {
  id: '0193a000-0000-7000-8000-000000000002',
  name: 'Sam Lee',
  email: 'sam@acme.test',
  role: 'ANALYST' as const
}
const reviewer = {
  id: '0193a000-0000-7000-8000-000000000003',
  name: 'Ana Ruiz',
  email: 'ana@acme.test',
  role: 'REVIEWER' as const
}
const firm = [owner, analyst, reviewer]

// Reads the list through the members query, as the page does, so a refetch re-renders it.
const Page = ({ currentUserId }: { currentUserId: string }) => {
  const { data } = useQuery(membersQueryOptions(ORG))

  return data ? (
    <ManagedMemberList
      currentUserId={currentUserId}
      firmName="Acme"
      members={data}
      orgId={ORG}
    />
  ) : null
}

const renderAs = async (caller: Members[number], lists: Members[] = [firm]) => {
  for (const list of lists) vi.mocked(fetchMembers).mockResolvedValueOnce(list)
  vi.mocked(fetchMembers).mockResolvedValue(lists.at(-1) ?? firm)
  const rules = getUserPermissions({ ...caller, orgId: ORG }).rules
  const rendered = await renderWithProviders(
    <AbilityProvider rules={rules}>
      <Page currentUserId={caller.id} />
    </AbilityProvider>
  )
  await screen.findByRole('table')

  return rendered
}

// An open modal hides the page from the accessibility tree, so look behind it too.
const rowOf = (name: string) => {
  const row = screen
    .getAllByRole('row', { hidden: true })
    .find((candidate) => within(candidate).queryByText(name))
  if (!row) throw new Error(`No row for ${name}`)

  return row
}

const openMenu = async (
  user: Awaited<ReturnType<typeof renderAs>>['user'],
  name: string
) => {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))

  return screen.findByRole('menu')
}

const chooseRole = async (
  user: Awaited<ReturnType<typeof renderAs>>['user'],
  name: string,
  label: string
) => {
  await openMenu(user, name)
  await user.click(
    screen.getByRole('menuitemradio', { name: new RegExp(`^${label}`) })
  )

  return screen.findByRole('alertdialog')
}

describe('ManagedMemberList', () => {
  it('an Owner sees an actions button on every row', async () => {
    await renderAs(owner)

    for (const member of firm)
      expect(
        screen.getByRole('button', { name: `Actions for ${member.name}` })
      ).toBeDefined()
  })

  it.each<[Role, Members[number]]>([
    ['ANALYST', analyst],
    ['REVIEWER', reviewer]
  ])('a %s sees no actions and no actions column', async (_, caller) => {
    await renderAs(caller)

    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getAllByRole('columnheader')).toHaveLength(3)
  })

  it('choosing a new role opens the change-role dialog and sends nothing until Confirm', async () => {
    const { user } = await renderAs(owner)

    const dialog = await chooseRole(user, 'Sam Lee', 'Reviewer')

    expect(within(dialog).getByText('Change Sam Lee’s role to Reviewer?'))
    expect(changeMemberRole).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(changeMemberRole).not.toHaveBeenCalled()
    // A menu left open behind the dialog would block the page after Cancel.
    expect(screen.queryByRole('menu', { hidden: true })).toBeNull()
  })

  it('a keyboard user lands back on the row trigger after Escape', async () => {
    const { user } = await renderAs(owner)
    screen.getByRole('button', { name: 'Actions for Sam Lee' }).focus()

    await user.keyboard('{Enter}')
    await screen.findByRole('menu')
    // Owner, Analyst, Reviewer: the third role.
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    await screen.findByRole('alertdialog')
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Actions for Sam Lee'
      )
    )
  })

  it('choosing the current role opens nothing', async () => {
    const { user } = await renderAs(owner)

    await openMenu(user, 'Sam Lee')
    await user.click(screen.getByRole('menuitemradio', { name: /^Analyst/ }))

    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })

  it('the remove dialog says their sign-in and other firms are kept, focuses Cancel, and Escape sends nothing', async () => {
    const { user } = await renderAs(owner)

    await openMenu(user, 'Sam Lee')
    await user.click(
      screen.getByRole('menuitem', { name: 'Remove from firm…' })
    )
    const dialog = await screen.findByRole('alertdialog')

    expect(within(dialog).getByText('Remove Sam Lee from Acme?'))
    expect(dialog.textContent).toContain(
      'Their sign-in and any other firms they belong to are not affected'
    )
    expect(dialog.textContent).not.toContain('Deleted')
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe('Cancel')
    )
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(removeMember).not.toHaveBeenCalled()
  })

  it('after a confirmed role change the row shows the new role without a reload', async () => {
    vi.mocked(changeMemberRole).mockResolvedValue({
      ...analyst,
      role: 'REVIEWER'
    })
    const { user } = await renderAs(owner, [
      firm,
      [owner, { ...analyst, role: 'REVIEWER' }, reviewer]
    ])

    const dialog = await chooseRole(user, 'Sam Lee', 'Reviewer')
    await user.click(
      within(dialog).getByRole('button', { name: 'Make Reviewer' })
    )

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(changeMemberRole).toHaveBeenCalledWith({
      data: { orgId: ORG, id: analyst.id, role: 'REVIEWER' }
    })
    await waitFor(() =>
      expect(within(rowOf('Sam Lee')).getByText('Reviewer')).toBeDefined()
    )
  })

  it('after a confirmed removal the row is gone', async () => {
    vi.mocked(removeMember).mockResolvedValue(analyst)
    const { user } = await renderAs(owner, [firm, [owner, reviewer]])

    await openMenu(user, 'Sam Lee')
    await user.click(
      screen.getByRole('menuitem', { name: 'Remove from firm…' })
    )
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Remove member' })
    )

    await waitFor(() => expect(screen.queryByText('Sam Lee')).toBeNull())
    expect(removeMember).toHaveBeenCalledWith({
      data: { orgId: ORG, id: analyst.id }
    })
  })

  it('a refused removal shows the message in the open dialog and the row stays', async () => {
    vi.mocked(removeMember).mockRejectedValue(
      overServerFnWire(new AppError('BAD_REQUEST', MEMBER_MESSAGES.lastOwner))
    )
    const { user } = await renderAs(owner)

    await openMenu(user, 'Sam Lee')
    await user.click(
      screen.getByRole('menuitem', { name: 'Remove from firm…' })
    )
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Remove member' })
    )

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Acme must keep at least one Owner. Make another member an Owner first.'
    )
    expect(within(rowOf('Sam Lee')).getByText('Analyst')).toBeDefined()
  })

  it('a last-Owner refusal shows the message in the open dialog and the row keeps its role', async () => {
    vi.mocked(changeMemberRole).mockRejectedValue(
      overServerFnWire(new AppError('BAD_REQUEST', MEMBER_MESSAGES.lastOwner))
    )
    const { user } = await renderAs(owner)

    const dialog = await chooseRole(user, 'Jane Doe', 'Analyst')
    await user.click(
      within(dialog).getByRole('button', { name: 'Become Analyst' })
    )

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Acme must keep at least one Owner. Make another member an Owner first.'
    )
    expect(screen.getByRole('alertdialog')).toBeDefined()
    // The busy confirm button keeps focus, so Tab can't leave the open dialog.
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(within(rowOf('Jane Doe')).getByText('Owner')).toBeDefined()
  })

  it("the caller's own row gets the stronger warnings", async () => {
    const { user } = await renderAs(owner)

    const change = await chooseRole(user, 'Jane Doe', 'Analyst')
    expect(within(change).getByText('Give up your Owner role?'))
    expect(change.textContent).toContain('Owners after this change')
    await user.click(within(change).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

    await openMenu(user, 'Jane Doe')
    await user.click(
      screen.getByRole('menuitem', { name: 'Remove me from firm…' })
    )
    const remove = await screen.findByRole('alertdialog')
    expect(within(remove).getByText('Remove yourself from Acme?'))
    expect(within(remove).getByText('(you)')).toBeDefined()
    expect(
      within(remove).getByRole('button', { name: 'Leave firm' })
    ).toBeDefined()
  })

  it('leaving your last firm with a failed login delete shows its own notice with a single Close button', async () => {
    vi.mocked(deleteUser).mockRejectedValue(
      overServerFnWire(
        new AppError('INTERNAL_ERROR', MEMBER_MESSAGES.partialRemoval)
      )
    )
    const { user } = await renderAs(owner, [[owner, analyst]])

    await openMenu(user, 'Jane Doe')
    await user.click(
      screen.getByRole('menuitem', { name: 'Remove me from firm…' })
    )
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Leave firm' }))

    expect(await within(dialog).findByText('You left Acme')).toBeDefined()
    expect(within(dialog).getByRole('status').textContent).toBe(
      MEMBER_MESSAGES.partialRemoval
    )
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['Close'])
  })
})

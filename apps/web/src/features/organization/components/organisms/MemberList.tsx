import type { MemberListItem } from '@shared/config'

import { SectionHeading } from '@/components/molecules'

import { MemberTable } from '../molecules/MemberTable'

import { MemberRow } from './MemberRow'

export const MemberList = ({
  members,
  currentUserId,
  renderActions
}: Readonly<{
  members: MemberListItem[]
  currentUserId: string
  renderActions?: (member: MemberListItem) => React.ReactNode
}>) => (
  <section className="flex flex-col gap-4">
    <SectionHeading
      as="h1"
      description={
        <>
          <span className="text-foreground font-mono">{members.length}</span>{' '}
          {members.length === 1 ? 'member' : 'members'}
        </>
      }
      title="Members"
    />
    <MemberTable withActions={renderActions !== undefined}>
      {members.map((member) => (
        <MemberRow
          actions={renderActions?.(member)}
          isCaller={member.id === currentUserId}
          key={member.id}
          member={member}
        />
      ))}
    </MemberTable>
  </section>
)

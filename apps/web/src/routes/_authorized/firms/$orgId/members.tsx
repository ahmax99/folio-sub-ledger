import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { PageTemplate, RouteError } from '@/components/layout'
import { getUserPermissions } from '@/features/auth/lib/permission'
import { MemberInvitations } from '@/features/invitations/components/organisms/MemberInvitations'
import { invitationsQueryOptions } from '@/features/invitations/lib/queries'
import { generatePageMetadata } from '@/features/metadata/utils/generatePageMetadata'
import { ManagedMemberList } from '@/features/organization/components/organisms/ManagedMemberList'
import { MemberListSkeleton } from '@/features/organization/components/organisms/MemberListSkeleton'
import { membersQueryOptions } from '@/features/organization/lib/queries'
import { PROTECTED_ROUTES } from '@/lib/routes'

// Every state of the page keeps the way back to this firm's home.
const MembersFrame = ({
  children
}: Readonly<{ children: React.ReactNode }>) => {
  const { orgId } = Route.useParams()

  return (
    <PageTemplate
      back={{
        to: PROTECTED_ROUTES.FIRM_HOME,
        params: { orgId },
        label: 'Back to Firm'
      }}
      maxWidth="wide"
    >
      {children}
    </PageTemplate>
  )
}

const MembersPage = () => {
  const { user } = Route.useRouteContext()
  const { data } = useSuspenseQuery(membersQueryOptions(user.orgId))

  return (
    <MembersFrame>
      <div className="flex flex-col gap-10">
        <ManagedMemberList
          currentUserId={user.id}
          firmName={user.organization.name}
          members={data}
          orgId={user.orgId}
        />
        <MemberInvitations orgId={user.orgId} />
      </div>
    </MembersFrame>
  )
}

export const Route = createFileRoute('/_authorized/firms/$orgId/members')({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        membersQueryOptions(context.user.orgId)
      ),
      getUserPermissions(context.user).can('manage', 'User') &&
        context.queryClient.ensureQueryData(
          invitationsQueryOptions(context.user.orgId)
        )
    ]),
  head: () =>
    generatePageMetadata({
      title: 'Members',
      description: "Your firm's members"
    }),
  pendingComponent: () => (
    <MembersFrame>
      <MemberListSkeleton />
    </MembersFrame>
  ),
  errorComponent: (props) => (
    <MembersFrame>
      <RouteError
        {...props}
        description="Check your connection and try again. If it keeps happening, sign out and back in."
        fill="parent"
        retry
        title="We couldn't load your firm's members"
      />
    </MembersFrame>
  ),
  component: MembersPage
})

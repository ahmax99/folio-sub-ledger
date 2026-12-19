import { createFileRoute, notFound } from '@tanstack/react-router'

import { SignedInNotFound } from '@/components/layout'
import { getUserPermissions } from '@/features/auth/lib/permission'

// Guards the list and every page of one portfolio, before any of their loaders run.
export const Route = createFileRoute('/_authorized/firms/$orgId/portfolios')({
  // A Reviewer has no Portfolio ability: they see the same not-found as an unknown firm, before any fetch.
  beforeLoad: ({ context }) => {
    if (!getUserPermissions(context.user).can('read', 'Portfolio'))
      throw notFound()
  },
  notFoundComponent: SignedInNotFound
})

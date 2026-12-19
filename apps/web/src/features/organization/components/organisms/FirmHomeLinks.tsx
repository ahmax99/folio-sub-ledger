import { Can } from '@casl/react'

import { ButtonLink } from '@/components/atoms/ButtonLink'
import { PROTECTED_ROUTES } from '@/lib/routes'

export const FirmHomeLinks = ({ orgId }: Readonly<{ orgId: string }>) => (
  <div className="flex flex-wrap gap-2">
    <Can a="Portfolio" I="read">
      <ButtonLink
        params={{ orgId }}
        to={PROTECTED_ROUTES.FIRM_PORTFOLIOS}
        variant="outline"
      >
        View portfolios
      </ButtonLink>
    </Can>
    <ButtonLink
      params={{ orgId }}
      to={PROTECTED_ROUTES.FIRM_MEMBERS}
      variant="outline"
    >
      View members
    </ButtonLink>
  </div>
)

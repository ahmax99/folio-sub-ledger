import { useNavigate } from '@tanstack/react-router'

import type { FirmList as Firms } from '@shared/config'

import { PROTECTED_ROUTES } from '@/lib/routes'

import { FirmList } from '../molecules/FirmList'

export const FirmChooser = ({ firms }: Readonly<{ firms: Firms }>) => {
  const navigate = useNavigate()

  return (
    <section
      aria-labelledby="firm-chooser-heading"
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-medium" id="firm-chooser-heading">
          Choose a firm
        </h1>
        <p className="text-muted-foreground text-sm">
          You belong to {firms.length} firms. Pick the one you want to work in.
        </p>
      </div>
      <FirmList
        firms={firms}
        onChoose={({ id }) =>
          navigate({ to: PROTECTED_ROUTES.FIRM_HOME, params: { orgId: id } })
        }
      />
    </section>
  )
}

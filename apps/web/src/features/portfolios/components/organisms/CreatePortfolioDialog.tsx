import { useStore } from '@tanstack/react-form'

import { AppError, type PortfolioBody, PortfolioModel } from '@shared/config'
import { ResultAsync } from 'neverthrow'

import { Button } from '@/components/atoms/Button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/molecules'
import { useAppForm } from '@/lib/form'
import { mapToAppError } from '@/lib/mapToAppError'

import { PORTFOLIO_COPY } from '../../constants/portfolioCopy'
import { useCreatePortfolio } from '../../hooks/useCreatePortfolio'

const NAME_HELP_ID = 'portfolio-name-help'

export const CreatePortfolioDialog = ({
  orgId,
  open,
  onOpenChange,
  finalFocus
}: Readonly<{
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus?: React.ComponentProps<typeof DialogContent>['finalFocus']
}>) => {
  const create = useCreatePortfolio(orgId)
  const defaultValues: PortfolioBody = { name: '' }
  const form = useAppForm({
    defaultValues,
    validators: { onChange: PortfolioModel.portfolioBody },
    onSubmit: async ({ value, formApi }) => {
      const result = await ResultAsync.fromPromise(
        create.mutateAsync(PortfolioModel.portfolioBody.parse(value)),
        mapToAppError
      )
      if (result.isOk()) {
        formApi.reset()
        onOpenChange(false)

        return
      }
      // The API sends a taken name without fields: put its fixed message on the name field.
      if (result.error.code === 'CONFLICT')
        throw new AppError('CONFLICT', result.error.message, {
          name: result.error.message
        })
      throw result.error
    }
  })
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting)

  const close = (next: boolean) => {
    if (next || isSubmitting) return
    form.reset()
    onOpenChange(false)
  }

  return (
    <Dialog onOpenChange={close} open={open}>
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{PORTFOLIO_COPY.dialogTitle}</DialogTitle>
          <DialogDescription>
            {PORTFOLIO_COPY.dialogDescription}
          </DialogDescription>
        </DialogHeader>
        <form.AppForm>
          <form.Form>
            <div className="flex flex-col gap-2">
              <form.AppField name="name">
                {(field) => (
                  <field.Input
                    aria-describedby={NAME_HELP_ID}
                    autoComplete="off"
                    label={PORTFOLIO_COPY.nameLabel}
                    placeholder={PORTFOLIO_COPY.namePlaceholder}
                  />
                )}
              </form.AppField>
              <p className="text-muted-foreground text-sm" id={NAME_HELP_ID}>
                {PORTFOLIO_COPY.nameHelp}
              </p>
            </div>
            <DialogFooter>
              <DialogClose
                disabled={isSubmitting}
                render={<Button variant="outline" />}
              >
                {PORTFOLIO_COPY.cancel}
              </DialogClose>
              <form.SubmitButton className="sm:w-auto">
                {PORTFOLIO_COPY.submit}
              </form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}

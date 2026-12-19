import { useStore } from '@tanstack/react-form'
import { useRef } from 'react'

import {
  AppError,
  PORTFOLIO_MESSAGES,
  type PortfolioBody,
  PortfolioModel
} from '@shared/config'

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
  const nameRef = useRef<HTMLInputElement>(null)
  const defaultValues: PortfolioBody = { name: '' }
  const form = useAppForm({
    defaultValues,
    validators: { onChange: PortfolioModel.portfolioBody },
    onSubmitInvalid: () => nameRef.current?.focus(),
    onSubmit: async ({ value, formApi }) => {
      const outcome = await create.mutateAsync(
        PortfolioModel.portfolioBody.parse(value)
      )
      if (outcome.status === 'name_taken') {
        // The submit button had focus and is disabled while submitting, which drops it.
        nameRef.current?.focus()
        throw new AppError('CONFLICT', PORTFOLIO_MESSAGES.nameTaken, {
          name: PORTFOLIO_MESSAGES.nameTaken
        })
      }
      formApi.reset()
      onOpenChange(false)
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
                    ref={nameRef}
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

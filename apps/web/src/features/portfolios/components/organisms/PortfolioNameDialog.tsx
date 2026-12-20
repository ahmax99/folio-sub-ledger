import { useStore } from '@tanstack/react-form'
import { useRef, useState } from 'react'

import {
  AppError,
  PORTFOLIO_MESSAGES,
  type PortfolioBody,
  PortfolioModel
} from '@shared/config'
import { TriangleAlertIcon } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import {
  Alert,
  AlertDescription,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/molecules'
import { useAppForm } from '@/lib/form'

import { currentNameLine, PORTFOLIO_COPY } from '../../constants/portfolioCopy'
import type {
  CreatePortfolioOutcome,
  RenamePortfolioOutcome
} from '../../schemas/portfolio.schema'

const NAME_HELP_ID = 'portfolio-name-help'

// The one-field form behind create and rename: they differ in copy, starting name and what saving does.
export const PortfolioNameDialog = ({
  open,
  onOpenChange,
  finalFocus,
  copy,
  currentName = '',
  onSave
}: Readonly<{
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus?: React.ComponentProps<typeof DialogContent>['finalFocus']
  // With `failed`, a save that fails shows it here; without it, the caller's mutation reports the error.
  copy: { title: string; description: string; submit: string; failed?: string }
  currentName?: string
  onSave: (
    body: PortfolioBody
  ) => Promise<CreatePortfolioOutcome | RenamePortfolioOutcome>
}>) => {
  const nameRef = useRef<HTMLInputElement>(null)
  const [hasFailed, setHasFailed] = useState(false)
  const defaultValues: PortfolioBody = { name: currentName }
  const form = useAppForm({
    defaultValues,
    validators: { onChange: PortfolioModel.portfolioBody },
    listeners: { onChange: () => setHasFailed(false) },
    onSubmitInvalid: () => nameRef.current?.focus(),
    onSubmit: async ({ value, formApi }) => {
      setHasFailed(false)
      const outcome = await onSave(
        PortfolioModel.portfolioBody.parse(value)
      ).catch((error: unknown) => {
        if (copy.failed) {
          setHasFailed(true)
          nameRef.current?.focus()
        }
        throw error
      })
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
    setHasFailed(false)
    onOpenChange(false)
  }

  return (
    <Dialog onOpenChange={close} open={open}>
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            {copy.description}{' '}
            {currentName && (
              <span className="text-foreground mt-2 block wrap-anywhere">
                {currentNameLine(currentName)}
              </span>
            )}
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
            {hasFailed && (
              <Alert role="alert" variant="destructive">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertDescription>{copy.failed}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <DialogClose
                disabled={isSubmitting}
                render={<Button variant="outline" />}
              >
                {PORTFOLIO_COPY.cancel}
              </DialogClose>
              <form.SubmitButton className="sm:w-auto">
                {copy.submit}
              </form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}

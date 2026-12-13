import { ActionButton } from '@/components/organisms'
import { mapToAppError } from '@/lib/mapToAppError'

import { useAccountActions } from '../../hooks/useAccountActions'
import { SettingsCard } from '../molecules/SettingsCard'

const copy = (firmName: string, isLastFirm: boolean) =>
  isLastFirm
    ? {
        title: 'Delete your account',
        description: `${firmName} is your only firm. Deleting your account removes you from it and deletes your login. This can’t be undone.`,
        action: 'Delete account',
        confirmTitle: 'Delete your account?',
        confirmDescription: `We’ll remove you from ${firmName} and delete your login. This can’t be undone.`
      }
    : {
        title: `Leave ${firmName}`,
        description:
          'You’ll lose access to this firm’s clients and records. Your login and your other firms stay as they are.',
        action: 'Leave firm',
        confirmTitle: `Leave ${firmName}?`,
        confirmDescription:
          'You’ll lose access straight away. To come back, an Owner has to invite you again. You keep your login and your other firms.'
      }

export const LeaveOrDeleteAccount = ({
  orgId,
  firmName,
  isLastFirm
}: Readonly<{ orgId: string; firmName: string; isLastFirm: boolean }>) => {
  const { leaveOrDelete } = useAccountActions(orgId)
  const text = copy(firmName, isLastFirm)
  const error = leaveOrDelete.error
    ? mapToAppError(leaveOrDelete.error).message
    : undefined

  return (
    <SettingsCard
      action={
        <ActionButton
          action={() => leaveOrDelete.mutate()}
          areYouSureDescription={text.confirmDescription}
          areYouSureTitle={text.confirmTitle}
          confirmLabel={text.action}
          error={error}
          isPending={leaveOrDelete.isPending}
          requireAreYouSure
          variant="destructive"
        >
          {text.action}
        </ActionButton>
      }
      description={text.description}
      title={text.title}
      variant="destructive"
    />
  )
}

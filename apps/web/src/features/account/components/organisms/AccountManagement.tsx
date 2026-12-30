'use client'

import { useNavigate } from '@tanstack/react-router'

import { TriangleAlert, User } from 'lucide-react'

import { Button } from '@/components/atoms'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '@/components/molecules'
import { PROTECTED_ROUTES } from '@/lib/routes'

import type { AccountTab } from '../../schemas/accountSearch.schema'
import { SettingsCard } from '../molecules/SettingsCard'

import { LeaveOrDeleteAccount } from './LeaveOrDeleteAccount'

interface AccountManagementProps {
  orgId: string
  firmName: string
  isLastFirm: boolean
  activeTab: AccountTab
  onTabChange: (tab: AccountTab) => void
}

export const AccountManagement = ({
  orgId,
  firmName,
  isLastFirm,
  activeTab,
  onTabChange
}: Readonly<AccountManagementProps>) => {
  const navigate = useNavigate()

  return (
    <Tabs
      onValueChange={(value) => onTabChange(value as AccountTab)}
      value={activeTab}
    >
      <TabsList className="grid h-fit w-full grid-cols-2">
        <TabsTrigger value="profile">
          <User />
          <span className="max-sm:hidden">Profile</span>
        </TabsTrigger>
        <TabsTrigger value="danger-zone">
          <TriangleAlert />
          <span className="max-sm:hidden">Danger Zone</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent
        className="flex flex-col justify-center gap-4"
        value="profile"
      >
        <h2 className="text-2xl font-medium">Settings</h2>
        <SettingsCard
          action={
            <Button
              onClick={() =>
                void navigate({
                  to: PROTECTED_ROUTES.FIRM_ACCOUNT_EDIT,
                  params: { orgId }
                })
              }
            >
              Update Profile
            </Button>
          }
          description="You can update your account name."
          title="Update Profile"
        />
      </TabsContent>

      <TabsContent
        className="flex flex-col justify-center gap-4"
        value="danger-zone"
      >
        <h2 className="text-2xl font-medium">Danger Zone</h2>
        <LeaveOrDeleteAccount
          firmName={firmName}
          isLastFirm={isLastFirm}
          orgId={orgId}
        />
      </TabsContent>
    </Tabs>
  )
}

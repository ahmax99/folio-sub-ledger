import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import { AppError, type OrgIdParams } from '@shared/config'
import { toast } from 'sonner'

import { leaveAndSignOut } from '@/features/auth/lib/leaveAndSignOut'
import { sessionQueryOptions } from '@/features/auth/lib/queries'
import { PROTECTED_ROUTES } from '@/lib/routes'

import { deleteUser, fetchPresignedUrl, updateUser } from '../account.functions'
import type { UpdateProfileSchema } from '../schemas/accountForm.schema'

const uploadAvatar = async (
  orgId: OrgIdParams['orgId'],
  image: File | null
) => {
  if (!image) return undefined

  const { presignedUrl, key } = await fetchPresignedUrl({
    data: { orgId, filename: image.name, contentType: image.type }
  })
  const response = await fetch(presignedUrl, {
    method: 'PUT',
    body: image,
    headers: { 'Content-Type': image.type }
  })
  if (!response.ok) throw new AppError('BAD_REQUEST', 'Failed to upload image')

  return key
}

export const useAccountActions = (orgId: OrgIdParams['orgId']) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const updateProfile = useMutation({
    mutationFn: async ({ name, image }: UpdateProfileSchema) =>
      updateUser({
        data: { orgId, name, imagePath: await uploadAvatar(orgId, image) }
      }),
    onSuccess: async () => {
      toast.success('Profile updated successfully')
      await queryClient.invalidateQueries({
        queryKey: sessionQueryOptions.queryKey
      })
      await navigate({
        to: PROTECTED_ROUTES.FIRM_ACCOUNT,
        params: { orgId },
        replace: true
      })
    }
  })

  const deleteAccount = useMutation({
    mutationFn: () => leaveAndSignOut(() => deleteUser({ data: { orgId } })),
    onSuccess: async () => {
      toast.success('Account deleted successfully')
      await queryClient.invalidateQueries({
        queryKey: sessionQueryOptions.queryKey
      })
    }
  })

  return { updateProfile, deleteAccount }
}

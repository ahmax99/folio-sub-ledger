import { Elysia } from 'elysia'

import { MembershipService } from '@/modules/users/membership.service.js'
import { UserService } from '@/modules/users/user.service.js'

export const userPlugin = new Elysia({ name: 'user-plugin' }).decorate({
  userService: UserService,
  membershipService: MembershipService
})

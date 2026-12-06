import type { MongoAbility } from '@casl/ability'
import type { PermissionAction, PermissionSubject } from '@shared/config'

type AppSubjects = 'all' | PermissionSubject | { id: string }

export type AppAbility = MongoAbility<[PermissionAction, AppSubjects]>

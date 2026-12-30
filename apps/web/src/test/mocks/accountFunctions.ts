import { vi } from 'vite-plus/test'

// Stand-ins for account.functions: a test file passes this module to vi.mock and asserts on the same functions.
export const updateUser = vi.fn()
export const deleteUser = vi.fn()
export const fetchPresignedUrl = vi.fn()

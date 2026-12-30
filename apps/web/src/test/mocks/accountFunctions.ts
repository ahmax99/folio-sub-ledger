import { vi } from 'vite-plus/test'

// One mock module for every test file: with isolate: false a hook loaded by an earlier file keeps these same functions.
export const updateUser = vi.fn()
export const deleteUser = vi.fn()
export const fetchPresignedUrl = vi.fn()

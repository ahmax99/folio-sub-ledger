import { describe, expect, it } from 'vite-plus/test'

import { INVITATION_COOKIE_OPTIONS } from '../../constants/cookie'

describe('invitation cookie', () => {
  it('is HttpOnly, SameSite=Lax and expires in an hour', () => {
    expect(INVITATION_COOKIE_OPTIONS).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60,
      path: '/'
    })
  })
})

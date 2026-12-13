import { describe, expect, it } from 'vite-plus/test'

import { isPublicImageKey, MediaModel } from '../media.model.js'

describe('MediaModel.imagePath', () => {
  it.each(['account/a.png', 'account/1700000000-a_b.png', 'a'])(
    'accepts %s',
    (path) => {
      expect(MediaModel.imagePath.safeParse(path).success).toBe(true)
    }
  )

  it.each([
    ['an empty path', ''],
    ['a parent segment', 'account/../admin'],
    ['a current-directory segment', './a.png'],
    ['a leading slash', '/etc/passwd'],
    ['an empty segment', 'account//a.png'],
    ['an encoded character', '%2e%2e/admin'],
    ['an over-long path', `account/${'a'.repeat(1024)}`]
  ])('rejects %s', (_case, path) => {
    expect(MediaModel.imagePath.safeParse(path).success).toBe(false)
  })

  it('validates the BFF query and the API wildcard param with one rule', () => {
    expect(MediaModel.imageQuery.safeParse({ path: '../a' }).success).toBe(
      false
    )
    expect(MediaModel.imageParams.safeParse({ '*': '../a' }).success).toBe(
      false
    )
    expect(MediaModel.imageParams.parse({ '*': 'account/a.png' })).toEqual({
      '*': 'account/a.png'
    })
  })
})

describe('isPublicImageKey', () => {
  it.each([
    ['account/a.png', true],
    ['account/nested/a.png', true],
    ['uploads/a.csv', false],
    ['accounts/a.png', false],
    ['account', false]
  ])('%s → %s', (key, expected) => {
    expect(isPublicImageKey(key)).toBe(expected)
  })
})

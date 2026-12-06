import { describe, expect, it } from 'vite-plus/test'

import { AuthModel } from '../auth.model.js'

const claims = {
  sub: 'test-sub',
  email: 'test@example.com',
  email_verified: true,
  name: 'Test User'
}

const parse = (payload: unknown) => AuthModel.idTokenClaims.safeParse(payload)

describe('AuthModel.idTokenClaims', () => {
  it('parses a payload with sub, email, email_verified true and name', () => {
    expect(parse(claims).data).toEqual(claims)
  })

  it('rejects a payload without email', () => {
    const { email: _email, ...emailless } = claims

    expect(parse(emailless).success).toBe(false)
  })

  it('rejects a payload whose sub is not a string', () => {
    expect(parse({ ...claims, sub: 42 }).success).toBe(false)
  })

  it("reads email_verified as false when the claim is missing or the string 'true'", () => {
    const { email_verified: _verified, ...unverified } = claims

    expect(parse(unverified).data?.email_verified).toBe(false)
    expect(
      parse({ ...claims, email_verified: 'true' }).data?.email_verified
    ).toBe(false)
  })

  it('leaves name undefined when it is missing or not a string', () => {
    const { name: _name, ...nameless } = claims

    expect(parse(nameless).data?.name).toBeUndefined()
    expect(parse({ ...claims, name: 7 }).data?.name).toBeUndefined()
  })

  it('keeps claims it does not declare out of the output without failing', () => {
    const result = parse({ ...claims, token_use: 'id' })

    expect(result.success).toBe(true)
    expect(result.data).not.toHaveProperty('token_use')
  })
})

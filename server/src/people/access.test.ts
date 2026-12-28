import type { Request } from 'express'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose'
import { describe, expect, it } from 'vitest'
import { cloudflareAccess } from './access.js'

const team = 'https://example.cloudflareaccess.com'
const pair = await generateKeyPair('RS256')
const stranger = await generateKeyPair('RS256')
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'one', alg: 'RS256' }] })
const emailOf = cloudflareAccess({ team, audience: 'potluck', keys })

const token = (claims: JWTPayload, { key = pair.privateKey, issuer = team, audience = 'potluck', ends = '1h' } = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'one' })
    .setIssuer(issuer)
    .setAudience([audience])
    .setExpirationTime(ends)
    .sign(key)
const request = (headers: Record<string, string>) =>
  ({ get: (name: string) => headers[name.toLowerCase()], log: { error: () => {} } }) as unknown as Request
const read = async (jwt: string | Promise<string>, from = emailOf) =>
  from(request({ 'cf-access-jwt-assertion': await jwt }))

describe('cloudflareAccess', () => {
  it('gives the email of whoever signed in, in lower case', async () => {
    expect(await read(token({ email: 'Sam@Example.com' }))).toBe('sam@example.com')
  })

  it('refuses a request without a token, even with the plain email header', async () => {
    const plain = request({ 'cf-access-authenticated-user-email': 'sam@example.com' })
    await expect(emailOf(plain)).rejects.toMatchObject({ status: 401 })
  })

  it.each([
    ['signed by someone else', { key: stranger.privateKey }],
    ['for another app', { audience: 'other' }],
    ['from another team', { issuer: 'https://other.cloudflareaccess.com' }],
    ['that has run out', { ends: '-1m' }],
  ])('refuses a token %s', async (_what, options) => {
    await expect(read(token({ email: 'sam@example.com' }, options))).rejects.toMatchObject({ status: 401 })
  })

  it('refuses something that is not a token', async () => {
    await expect(read('nonsense')).rejects.toMatchObject({ status: 401 })
  })

  it('refuses a service token, which is not a person', async () => {
    await expect(read(token({ common_name: 'a-program', sub: '' }))).rejects.toMatchObject({ status: 403 })
  })

  it("doesn't call it a bad sign-in when the keys can't be fetched", async () => {
    const offline = cloudflareAccess({
      team,
      audience: 'potluck',
      keys: () => Promise.reject(new TypeError('fetch failed')),
    })
    await expect(read(token({ email: 'sam@example.com' }), offline)).rejects.toMatchObject({ status: 503 })
  })
})

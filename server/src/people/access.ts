import type { Request } from 'express'
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { RequestError } from '../lib/errors.js'

interface Access {
  /** Such as https://example.cloudflareaccess.com. */
  team: string
  /** Potluck's own tag, so a sign-in to another app behind the same login doesn't count. */
  audience: string
  keys?: JWTVerifyGetKey
}

/**
 * Reads who signed in from the token Cloudflare Access adds to each request. The plain email
 * header it also adds is ignored: anyone who reaches the server directly could write that one.
 */
export function cloudflareAccess({
  team,
  audience,
  keys = createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`)),
}: Access) {
  return async (req: Request): Promise<string> => {
    const token = req.get('cf-access-jwt-assertion')
    if (!token) throw new RequestError(401, 'Sign in to see your plants.')
    let email: unknown
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer: team,
        audience,
        algorithms: ['RS256'],
        requiredClaims: ['exp'],
      })
      email = payload.email
    } catch (err) {
      const badToken = err instanceof errors.JOSEError && !(err instanceof errors.JWKSTimeout)
      // Plain JOSEError is what it throws when Cloudflare answers with an error.
      if (badToken && err.code !== 'ERR_JOSE_GENERIC') {
        throw new RequestError(401, 'Your sign-in has ended. Reload the page to sign in again.')
      }
      req.log.error({ err }, 'could not get the sign-in keys')
      throw new RequestError(503, "Can't check your sign-in right now. Try again in a minute.")
    }
    // A service token, as programs use, has no email and isn't a person.
    if (typeof email !== 'string' || !email) {
      throw new RequestError(403, "This sign-in doesn't belong to a person.")
    }
    return email.toLowerCase()
  }
}

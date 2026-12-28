import type { Already } from '@potluck/shared'

/** An error whose message is safe and useful to show to the person. */
export class RequestError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503,
    message: string,
    /** The input the message is about, so a form can point to it. */
    readonly field?: string,
  ) {
    super(message)
  }
}

/** Refuses care someone may not know was already done that day. */
export class AlreadyDone extends RequestError {
  constructor(readonly already: Already) {
    super(409, 'This was already done that day.')
  }
}

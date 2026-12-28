/** An error whose message is safe and useful to show to the person. */
export class RequestError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 503,
    message: string,
    /** The input the message is about, so a form can point to it. */
    readonly field?: string,
  ) {
    super(message)
  }
}

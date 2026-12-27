/** An error whose message is safe and useful to show to the person. */
export class RequestError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
    /** The input the message is about, so a form can point to it. */
    readonly field?: string,
  ) {
    super(message)
  }
}

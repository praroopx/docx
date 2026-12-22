/** An error whose message is written for the person using the app. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

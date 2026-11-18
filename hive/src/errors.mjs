/** An error the control API reports as { error: code } with the given HTTP status. */
export class HiveError extends Error {
  constructor (code, status = 400, extra = undefined) {
    super(code)
    this.code = code
    this.status = status
    this.extra = extra
  }
}

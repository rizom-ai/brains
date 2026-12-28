/** The brain could not be reached: nothing was changed by this request. */
export class DriveOfflineError extends Error {
  constructor(cause: unknown) {
    super("The brain cannot be reached", { cause });
    this.name = "DriveOfflineError";
  }
}

/**
 * The brain is there but not answering for now: a gateway or the brain
 * itself said so (502, 503, 504, 429), as during a deploy. Nothing was
 * changed by this request; it is tried again later.
 */
export class DriveUnavailableError extends Error {
  constructor(status: number) {
    super(`The brain is not answering for now (${status})`);
    this.name = "DriveUnavailableError";
  }
}

/** The app password is wrong, revoked or expired. */
export class DriveAuthError extends Error {
  constructor() {
    super("The brain did not accept the app password");
    this.name = "DriveAuthError";
  }
}

/** The address answers, but has no drive there. */
export class DriveMissingError extends Error {
  constructor(status: number) {
    super(`No drive answers at this address (${status})`);
    this.name = "DriveMissingError";
  }
}

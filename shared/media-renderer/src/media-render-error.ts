export type MediaRenderErrorCode =
  | "browser-launch-failed"
  | "render-timeout"
  | "output-too-large"
  | "invalid-output"
  | "page-refused";

export class MediaRenderError extends Error {
  public readonly code: MediaRenderErrorCode;
  /** What a refusing page said about why, for a caller that acts on it. */
  public readonly details: unknown;

  constructor(message: string, code: MediaRenderErrorCode, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
    this.name = "MediaRenderError";
  }
}

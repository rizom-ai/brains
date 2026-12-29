/** Atomic wire-version change: both endpoints speak only Effect RPC v3. */
export const BROKER_PROTOCOL_VERSION = 3;
export const MAX_FRAME_BYTES: number = 8 * 1024 * 1024;
export const MAX_PAYLOAD_BYTES: number = 4 * 1024 * 1024;

export type ProtocolErrorCode =
  "frame-too-large" | "malformed" | "version-mismatch";

export class ProtocolError extends Error {
  readonly code: ProtocolErrorCode;
  constructor(code: ProtocolErrorCode, message: string) {
    super(message);
    this.name = "ProtocolError";
    this.code = code;
  }
}

/** Promise-facade status; no Effect or RPC types escape the wire boundary. */
export interface StatusMessage {
  type: "status";
  version: number;
  requestId: string;
  brokerId: string;
  checkouts: string[];
  ambiguousRequestIds: string[];
  evidenceComplete: boolean;
  recoveryPending: boolean;
  admitsMutations: boolean;
  /** How often it could not record what it did; see `OpenAdmission`. */
  doubts: number;
}

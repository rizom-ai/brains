/**
 * Encrypts secrets a brain stores, with a key the shell derives from the
 * deployment's `BRAIN_ENCRYPTION_KEY` for one purpose. Plugins and services
 * get a sealer, never the key.
 */
export interface Sealer {
  /** The value sealed; `context`, when given, must match to open it. */
  seal(plaintext: string, context?: string): string;
  /**
   * The value opened. A value stored before encryption, without the sealed
   * prefix, is returned as it is. Throws when the value was sealed for
   * another purpose, deployment or context, or was changed.
   */
  open(stored: string, context?: string): string;
}

export interface ISealingNamespace {
  /** A sealer for one purpose, or none when the brain has no key. */
  forPurpose(purpose: string): Sealer | undefined;
}

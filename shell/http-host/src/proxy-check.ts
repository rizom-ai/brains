import type { RuntimeHealthCheck } from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import {
  cameThroughProxy,
  DEFAULT_TRUSTED_PROXY,
  isLocalAddress,
  isPrivatePeer,
  type TrustedProxy,
} from "@brains/utils/network";

/**
 * Whether the proxy in front of the brain names the visitors it passes on. One
 * the brain was not told about does not, and every visitor then has the
 * proxy's address: what limits one network leaves them out, and this says so,
 * once in the log and in the health for as long as it lasts. It only warns:
 * the brain works, and a deploy may be what repairs the setting.
 */
export class ProxyCheck {
  private readonly message: string;
  private readonly logger: Logger;
  /** By the latest visitor the proxy passed on. */
  private unnamed = false;
  private logged = false;

  constructor(logger: Logger, proxy: TrustedProxy = DEFAULT_TRUSTED_PROXY) {
    this.logger = logger;
    this.message = `Visitors cannot be told apart, so forms and visitor questions have only their site-wide limits: the proxy in front of this brain does not name them. Set http.proxy in brain.yaml to what is in front (it is "${proxy}").`;
  }

  /** One request, from its socket peer, and the visitor the host made of it. */
  see(
    peer: string | undefined,
    visitor: string | undefined,
    headers: Headers,
  ): void {
    if (!isLocalAddress(visitor)) {
      // A visitor who reached the port itself says nothing about the proxy.
      if (isPrivatePeer(peer)) this.unnamed = false;
      return;
    }
    if (!cameThroughProxy(headers)) return;
    this.unnamed = true;
    if (this.logged) return;
    this.logged = true;
    this.logger.warn(this.message, { address: visitor });
  }

  health(): Omit<RuntimeHealthCheck, "name"> {
    return this.unnamed
      ? { status: "warning", message: this.message }
      : { status: "healthy" };
  }
}

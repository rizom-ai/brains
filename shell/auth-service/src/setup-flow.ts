import { randomUUID } from "node:crypto";
import { SerialQueue } from "@brains/utils/serial-queue";
import type { AddPasskeyInput } from "./credential-store";
import type { PasskeyService } from "./passkey-service";
import {
  setupTokenId,
  type HandedOutSetupLink,
  type SaveSetupTokenOptions,
  type TargetedSetupStatePersistence,
} from "./setup-state-store";
import { absoluteUrl } from "./issuer";
import { htmlResponse } from "./http-responses";
import {
  renderInactiveSetupPage,
  renderSetupPage,
  renderSetupSessionConflictPage,
} from "./pages";

export const DEFAULT_SETUP_TOKEN_TTL_SECONDS: number = 24 * 60 * 60;

interface SetupTokenState {
  token: string;
  expiresAt: number;
}

export interface PasskeySetupRequired {
  setupUrl: string;
  expiresAt: number;
  setupTokenId: string;
}

export interface ResolvedSetupToken {
  token: string;
  targetUserId: string | null;
  deliveryClaimId: string | null;
}

export interface SetupFlowOptions {
  setupStateStore: TargetedSetupStatePersistence;
  passkeyService: PasskeyService;
  /** Whether anyone signs in without a passkey, through a linked brain. */
  hasOtherSignIn?: () => Promise<boolean>;
  setupTokenTtlSeconds?: number;
  /** Where a person lands after registering their first passkey; defaults to "/". */
  resolveHomePath?: () => string;
  resolveSessionUserId?: (request: Request) => Promise<string | undefined>;
}

/**
 * One-shot passkey setup flow: the single-use setup token lifecycle, the
 * setup page it gates, and the record of setup email deliveries.
 */
export class SetupFlow {
  private readonly setupStateStore: TargetedSetupStatePersistence;
  private readonly passkeyService: PasskeyService;
  private readonly hasOtherSignIn: () => Promise<boolean>;
  private readonly setupTokenTtlSeconds: number;
  private readonly resolveSessionUserId:
    ((request: Request) => Promise<string | undefined>) | undefined;
  private readonly setupOperations = new SerialQueue();
  private readonly resolveHomePath: () => string;
  private setupToken: SetupTokenState | undefined;

  constructor(options: SetupFlowOptions) {
    this.setupStateStore = options.setupStateStore;
    this.passkeyService = options.passkeyService;
    this.hasOtherSignIn =
      options.hasOtherSignIn ?? (async (): Promise<boolean> => false);
    this.setupTokenTtlSeconds =
      options.setupTokenTtlSeconds ?? DEFAULT_SETUP_TOKEN_TTL_SECONDS;
    this.resolveSessionUserId = options.resolveSessionUserId;
    this.resolveHomePath = options.resolveHomePath ?? ((): string => "/");
  }

  /**
   * Whether someone can sign in to this brain already, so the first-passkey
   * setup link must not work: with a passkey, or through a linked brain once
   * the last passkey is gone.
   */
  async isSetUp(): Promise<boolean> {
    return (
      (await this.passkeyService.hasCredentials()) ||
      (await this.hasOtherSignIn())
    );
  }

  ensureSetupToken(): Promise<SetupTokenState | undefined> {
    return this.setupOperations.run(() => this.ensureSetupTokenInternal());
  }

  private async ensureSetupTokenInternal(): Promise<
    SetupTokenState | undefined
  > {
    const activeSetupToken = await this.getActiveSetupToken();
    if (activeSetupToken) return activeSetupToken;
    const now = Math.floor(Date.now() / 1000);
    if (await this.setupStateStore.hasActiveSetupToken(now)) {
      // Someone holds that link: another would end it.
      return (await this.setupStateStore.handedOutSetupLink(now))
        ? undefined
        : this.createSetupToken();
    }

    return this.createSetupToken();
  }

  private async createSetupToken(
    options: SaveSetupTokenOptions = {},
  ): Promise<SetupTokenState> {
    const setupToken = {
      token: `setup_${randomUUID()}`,
      expiresAt: Math.floor(Date.now() / 1000) + this.setupTokenTtlSeconds,
    };
    await this.setupStateStore.saveSetupToken(setupToken, options);
    this.setupToken = setupToken;
    return setupToken;
  }

  /**
   * This process's token while the shared store still holds it active.
   * Another process may have rotated it, which leaves the cached copy dead.
   */
  private async getActiveSetupToken(): Promise<SetupTokenState | undefined> {
    this.setupToken = await this.setupStateStore.getValidSetupToken(
      Math.floor(Date.now() / 1000),
    );
    return this.setupToken;
  }

  getValidSetupToken(): SetupTokenState | undefined {
    if (!this.setupToken) return undefined;
    if (this.setupToken.expiresAt <= Math.floor(Date.now() / 1000)) {
      this.setupToken = undefined;
      return undefined;
    }
    return this.setupToken;
  }

  async resolveSetupToken(
    request: Request,
  ): Promise<ResolvedSetupToken | undefined> {
    const url = new URL(request.url);
    const token =
      url.searchParams.get("setup_token") ?? url.searchParams.get("token");
    return token ? this.resolveToken(token) : undefined;
  }

  async resolveToken(token: string): Promise<ResolvedSetupToken | undefined> {
    const target = await this.setupStateStore.getSetupTokenTarget(
      token,
      Math.floor(Date.now() / 1000),
    );
    return target ? { token, ...target } : undefined;
  }

  /** Where a person lands once they are in. */
  homePath(): string {
    return this.resolveHomePath();
  }

  async hasValidSetupToken(request: Request): Promise<boolean> {
    return Boolean(await this.resolveSetupToken(request));
  }

  async hasConflictingAccountSession(
    request: Request,
    setup: ResolvedSetupToken,
  ): Promise<boolean> {
    if (!setup.targetUserId || !this.resolveSessionUserId) return false;
    const sessionUserId = await this.resolveSessionUserId(request);
    return sessionUserId !== undefined && sessionUserId !== setup.targetUserId;
  }

  /** Lets the first person in: false when their link no longer works. */
  registerFirstPasskey(
    token: string,
    passkey: AddPasskeyInput,
  ): Promise<boolean> {
    return this.setupOperations.run(async () => {
      const registered = await this.setupStateStore.registerFirstPasskey(
        token,
        passkey,
      );
      // Registering ends every link, whichever one was used.
      if (registered || this.setupToken?.token === token) {
        this.setupToken = undefined;
      }
      return registered;
    });
  }

  /** Clear first-Anchor setup state after initial bootstrap completes. */
  clearSetupState(): Promise<void> {
    return this.setupOperations.run(async () => {
      this.setupToken = undefined;
      await this.setupStateStore.clearSetupState();
    });
  }

  getSetupUrl(issuer: string): string | undefined {
    const setupToken = this.getValidSetupToken();
    if (!setupToken) return undefined;
    return absoluteUrl(
      issuer,
      `/setup?token=${encodeURIComponent(setupToken.token)}`,
    );
  }

  getPasskeySetupRequired(
    issuer: string,
    options: { rotateHidden?: boolean } = {},
  ): Promise<PasskeySetupRequired | undefined> {
    return this.setupOperations.run(async () => {
      if (await this.isSetUp()) return undefined;
      let setupToken = await this.getActiveSetupToken();
      if (!setupToken && options.rotateHidden) {
        const now = Math.floor(Date.now() / 1000);
        if (await this.setupStateStore.handedOutSetupLink(now)) {
          return undefined;
        }
        setupToken = await this.createSetupToken();
      }
      return setupToken ? this.asRequired(issuer, setupToken) : undefined;
    });
  }

  /**
   * A new first-passkey link in place of any before it, a mailed one
   * included. For the operator of the machine only: asked for from anywhere
   * else, it would let someone end the link the owner was sent. It is recorded
   * as the operator's, so that no restart replaces it while it still works.
   */
  replaceSetupLink(issuer: string): Promise<PasskeySetupRequired | undefined> {
    return this.setupOperations.run(async () =>
      (await this.isSetUp())
        ? undefined
        : this.asRequired(
            issuer,
            await this.createSetupToken({ operatorIssued: true }),
          ),
    );
  }

  /** Who holds the link that lets the owner in, while nobody can sign in. */
  async handedOutSetupLink(): Promise<HandedOutSetupLink | undefined> {
    return (await this.isSetUp())
      ? undefined
      : this.setupStateStore.handedOutSetupLink(Math.floor(Date.now() / 1000));
  }

  private asRequired(
    issuer: string,
    setupToken: SetupTokenState,
  ): PasskeySetupRequired {
    return {
      setupUrl: absoluteUrl(
        issuer,
        `/setup?token=${encodeURIComponent(setupToken.token)}`,
      ),
      expiresAt: setupToken.expiresAt,
      setupTokenId: setupTokenId(setupToken.token),
    };
  }

  async createUserPasskeySetup(
    userId: string,
    issuer: string,
    options: { deliveryClaimId?: string } = {},
  ): Promise<PasskeySetupRequired> {
    const setupToken = {
      token: `setup_${randomUUID()}`,
      expiresAt: Math.floor(Date.now() / 1000) + this.setupTokenTtlSeconds,
    };
    await this.setupStateStore.saveTargetedSetupToken(
      setupToken,
      userId,
      options,
    );
    return this.asRequired(issuer, setupToken);
  }

  async handleSetupPage(request: Request): Promise<Response> {
    const setup = await this.resolveSetupToken(request);
    if (setup?.targetUserId == null && (await this.isSetUp())) {
      return htmlResponse(renderInactiveSetupPage, 404);
    }
    if (!setup) {
      return new Response("Not Found", { status: 404 });
    }
    if (await this.hasConflictingAccountSession(request, setup)) {
      const url = new URL(request.url);
      return htmlResponse(
        (nonce) =>
          renderSetupSessionConflictPage(`${url.pathname}${url.search}`, nonce),
        409,
      );
    }

    return htmlResponse((nonce) =>
      renderSetupPage(setup.token, nonce, this.homePath(), {
        // The first person here has nobody to be invited by.
        throughBrain: setup.targetUserId !== null,
      }),
    );
  }

  async hasSetupDelivery(
    setupTokenIdValue: string,
    recipient: string,
  ): Promise<boolean> {
    return this.setupStateStore.hasDelivery(setupTokenIdValue, recipient);
  }

  async recordSetupDelivery(
    setupTokenIdValue: string,
    recipient: string,
    options: { deliveryId?: string } = {},
  ): Promise<void> {
    await this.setupStateStore.recordDelivery(
      setupTokenIdValue,
      recipient,
      options,
    );
  }

  /** Call before the mail leaves: the link then outlives a restart. */
  beginSetupEmail(setupTokenIdValue: string, recipient: string): Promise<void> {
    return this.setupStateStore.beginMailing(setupTokenIdValue, recipient);
  }

  cancelSetupEmail(setupTokenIdValue: string): Promise<void> {
    return this.setupStateStore.cancelMailing(setupTokenIdValue);
  }

  async hasSetupEmailDelivery(
    setupTokenIdValue: string,
    recipient: string,
  ): Promise<boolean> {
    return this.hasSetupDelivery(setupTokenIdValue, recipient);
  }

  async recordSetupEmailDelivery(
    setupTokenIdValue: string,
    recipient: string,
    options: { deliveryId?: string } = {},
  ): Promise<void> {
    await this.recordSetupDelivery(setupTokenIdValue, recipient, options);
  }
}

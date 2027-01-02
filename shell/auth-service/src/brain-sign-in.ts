import { createHash, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { createLocalJWKSet, jwtVerify } from "jose";
import { isBrainBotUserId } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { ClientMetadataFetch } from "./client-metadata-document";
import { safeRelativeReturnTo } from "./http-responses";
import { isSecureRequest } from "./secure-request";
import { MATRIX_USER_ID_CLAIM } from "./openid-claims";
import {
  checkPublicHttpsUrl,
  connectToChecked,
  readBoundedJson,
  UnsafePublicResourceError,
  type CheckedPublicUrl,
} from "@brains/utils/safe-public-fetch";
import type { ResolvedAddress } from "./public-destination";
import { getCookie, hostCookieName } from "./host-cookies";
import { AttemptLimiter, type AttemptLimits } from "./attempt-limiter";

export const BRAIN_SIGN_IN_CLIENT_PATH = "/auth/brain-sign-in/client.json";
export const BRAIN_SIGN_IN_START_PATH = "/auth/brain-sign-in/start";
export const BRAIN_SIGN_IN_CALLBACK_PATH = "/auth/brain-sign-in/callback";

const MATRIX_USER_ID = /^@([a-z0-9._=/+-]{1,200}):([a-z0-9.-]+(?::[0-9]+)?)$/;

const BINDING_COOKIE = "brains_brain_sign_in";
const PENDING_TTL_SECONDS = 10 * 60;
/**
 * Counted over the time a started sign-in waits for its answer, so the
 * overall limit is also how many wait at once.
 */
const START_LIMITS: AttemptLimits = {
  perNetwork: 30,
  overall: 1_000,
  windowSeconds: PENDING_TTL_SECONDS,
};
/** Of strangers' starts, those by networks that started one already. */
const STRANGERS_AGAIN = 200;
/** What a refused start is told to wait. */
export const BRAIN_SIGN_IN_RETRY_AFTER_SECONDS: number =
  START_LIMITS.windowSeconds;
/** How long a brain's configuration serves the next starts. */
const DISCOVERY_TTL_MS = 60_000;
/** How long a brain that could not be read is not asked again. */
const DISCOVERY_FAILURE_TTL_MS = 10_000;
const DISCOVERY_MAX_ENTRIES = 256;
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_RESPONSE_BYTES = 64 * 1024;
const SIGN_IN_SCOPE = "openid profile";

/** How this brain reaches another brain. Tests replace both. */
export interface BrainSignInNetwork {
  fetch: ClientMetadataFetch;
  resolveAddresses: (hostname: string) => Promise<ResolvedAddress[]>;
}

/** `join`: come in with an invitation, and sign in through that brain. */
export type BrainSignInMode = "link" | "sign-in" | "join";

/** What someone can do here without the other brain. */
const WITHOUT_BRAIN: Record<BrainSignInMode, string> = {
  link: "Sign in with your passkey instead.",
  "sign-in": "Sign in with your passkey instead.",
  join: "Create a passkey here instead.",
};
const TRY_AGAIN: Record<BrainSignInMode, string> = {
  link: "or sign in with your passkey",
  "sign-in": "or sign in with your passkey",
  join: "or create a passkey here",
};

/** What the brain the person signed in through says about them. */
export interface LinkedBrainAccount {
  issuer: string;
  subject: string;
  /** How the account reads on the Account page, e.g. ada@a.example. */
  label: string;
  /** What that brain says is their Matrix account, not yet checked. */
  matrixUserId?: unknown;
}

/** Why a Matrix account another brain named was not taken over. */
export type MatrixIgnoredReason = "malformed" | "foreign_server" | "bot";

/**
 * The Matrix account a brain names, when that brain can speak for it: only
 * one on the homeserver at its own domain. Anything else would let a brain
 * claim an account someone else runs.
 */
export function matrixAccountFrom(
  issuer: string,
  claim: unknown,
): { matrixUserId: string } | { ignored: MatrixIgnoredReason } {
  const [, localpart, server] =
    (typeof claim === "string" ? MATRIX_USER_ID.exec(claim) : null) ?? [];
  if (typeof claim !== "string" || !localpart || !server) {
    return { ignored: "malformed" };
  }
  if (server !== new URL(issuer).host) return { ignored: "foreign_server" };
  if (isBrainBotUserId(claim)) return { ignored: "bot" };
  return { matrixUserId: claim };
}

export interface BrainSignInOptions {
  network?: BrainSignInNetwork;
  /** The person signed in to this brain, if any. */
  resolveSessionUserId(request: Request): Promise<string | undefined>;
  /** Whether some person on this brain linked the brain at this issuer. */
  hasLinkedIssuer(issuer: string): Promise<boolean>;
  /** Records the account as the person's linked brain. Throws when refused. */
  link(userId: string, account: LinkedBrainAccount): Promise<void>;
  /** The active person who linked this account, or why there is none. */
  resolveLinked(
    issuer: string,
    subject: string,
  ): Promise<{ userId: string } | { refused: "unlinked" | "inactive" }>;
  /** Links the Matrix account that brain speaks for. Never throws. */
  linkMatrixAccount(
    userId: string,
    account: LinkedBrainAccount,
    matrixUserId: string,
  ): Promise<void>;
  recordMatrixIgnored(
    reason: MatrixIgnoredReason,
    userId: string,
    issuer: string,
  ): Promise<void>;
  /**
   * Starts this brain's own session for the person, while the link they
   * signed in through still stands; undefined once it was removed.
   */
  createSession(
    userId: string,
    account: LinkedBrainAccount,
    request: Request,
  ): Promise<{ cookie: string } | undefined>;
  /** By the visitor at the address the host resolved. */
  recordFailure(
    reason: string,
    issuer: string | undefined,
    visitorAddress: string | undefined,
  ): Promise<void>;
  /** Invitations, which someone holds by their setup token. */
  invitations: {
    /** Whom it is for, or why it cannot be used in this browser. */
    open(
      request: Request,
      setupToken: string,
    ): Promise<{ userId: string } | { refused: string }>;
    /** Uses it up, with the account as their way in. Throws when refused. */
    accept(
      setupToken: string,
      userId: string,
      account: LinkedBrainAccount,
    ): Promise<void>;
    /** Where they land once they are in. */
    homePath(): string;
  };
  now?: () => number;
}

/** Whom a round trip is for, as far as this brain knows when it starts. */
type SignInStarter =
  | { mode: "sign-in"; returnTo: string }
  | { mode: "link"; returnTo: string; userId: string }
  | JoinStarter;

interface JoinStarter {
  mode: "join";
  returnTo: string;
  /** The person invited, who holds the invitation by its token. */
  userId: string;
  setupToken: string;
}

interface RoundTrip {
  issuer: string;
  bindingHash: string;
  codeVerifier: string;
  nonce: string;
  clientId: string;
  redirectUri: string;
  endpoints: BrainEndpoints;
  /** Whether that brain names itself in its answer, as it said it does. */
  saysWho: boolean;
  expiresAt: number;
}

/** A round trip someone has not come back from. */
type PendingSignIn = RoundTrip & SignInStarter;

/** What a brain says of itself, as its sign-ins need it. */
type Discovery = Pick<RoundTrip, "endpoints" | "saysWho">;

interface BrainEndpoints {
  authorization: string;
  token: string;
  jwks: string;
  revocation?: string | undefined;
}

/** A refusal the person sees, with where to go next. */
export class BrainSignInError extends Error {
  readonly status: 400 | 401 | 429;
  readonly reason: string;

  constructor(message: string, status: 400 | 401 | 429, reason: string) {
    super(message);
    this.name = "BrainSignInError";
    this.status = status;
    this.reason = reason;
  }
}

export type BrainSignInOutcome =
  | { ok: true; location: string; cookies: string[] }
  | {
      ok: false;
      message: string;
      mode: BrainSignInMode | undefined;
      returnTo: string;
      cookies: string[];
    };

const domain = z.string().trim().min(1).max(255);
const startRequestSchema = z.discriminatedUnion("mode", [
  z.strictObject({
    mode: z.enum(["link", "sign-in"]),
    domain,
    returnTo: z.string().max(2_000).optional(),
  }),
  z.strictObject({
    mode: z.literal("join"),
    domain,
    setupToken: z.string().min(1).max(200),
  }),
]);

const discoverySchema = z.looseObject({
  issuer: z.string(),
  authorization_endpoint: z.url(),
  token_endpoint: z.url(),
  jwks_uri: z.url(),
  revocation_endpoint: z.url().optional(),
  authorization_response_iss_parameter_supported: z.boolean().optional(),
});

const tokenResponseSchema = z.looseObject({
  id_token: z.string().min(1),
  access_token: z.string().optional(),
  refresh_token: z.string().optional(),
});

const jwksSchema = z.object({
  keys: z.array(z.looseObject({ kty: z.string() })),
});

const idTokenClaimsSchema = z.looseObject({
  sub: z.string().min(1),
  nonce: z.string().optional(),
  name: z.string().optional(),
  preferred_username: z.string().optional(),
  // Checked on its own: a claim this brain cannot use never stops a sign-in.
  [MATRIX_USER_ID_CLAIM]: z.unknown().optional(),
});

/**
 * Signing in through another brain. This brain is an OpenID Connect client
 * of whichever brain a person names: it publishes its client metadata
 * document, sends the person to the other brain with PKCE, a state and a
 * nonce, and verifies the ID token that comes back. A link records that
 * brain's account on the signed-in person; a sign-in finds the person who
 * linked it and starts this brain's own session. Every request to the other
 * brain goes only to a public address.
 */
export class BrainSignIn {
  private readonly options: BrainSignInOptions;
  private readonly network: BrainSignInNetwork;
  private readonly now: () => number;
  private readonly pending = new Map<string, PendingSignIn>();
  /**
   * Counted apart, so strangers on the login page cannot use up the starts
   * of people signed in or invited here.
   */
  private readonly starts: { strangers: AttemptLimiter; known: AttemptLimiter };
  private readonly discovered = new Map<
    string,
    { expiresAt: number; answer: Promise<Discovery> }
  >();

  constructor(options: BrainSignInOptions) {
    this.options = options;
    this.network = options.network ?? {
      fetch: (input, init): Promise<Response> => globalThis.fetch(input, init),
      resolveAddresses: async (hostname): Promise<ResolvedAddress[]> =>
        lookup(hostname, { all: true, verbatim: true }),
    };
    this.now = options.now ?? Date.now;
    this.starts = {
      strangers: new AttemptLimiter(
        { ...START_LIMITS, again: STRANGERS_AGAIN },
        this.now,
      ),
      known: new AttemptLimiter(START_LIMITS, this.now),
    };
  }

  /** This brain as a client: the document another brain resolves. */
  clientMetadataDocument(issuer: string): Record<string, unknown> {
    return {
      client_id: clientId(issuer),
      client_name: new URL(issuer).host,
      client_uri: issuer,
      redirect_uris: [redirectUri(issuer)],
      application_type: "web",
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code"],
      response_types: ["code"],
      scope: SIGN_IN_SCOPE,
    };
  }

  /**
   * Starts a round trip to the brain the person named. Answers where to send
   * the browser, and the cookie that ties the answer to this browser.
   * `visitorAddress` is the visitor the host resolved; starts are counted
   * per network.
   */
  async start(
    request: Request,
    issuer: string,
    body: unknown,
    visitorAddress?: string,
  ): Promise<{ location: string; cookie: string }> {
    const parsed = startRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BrainSignInError(
        "Enter the domain of your brain",
        400,
        "invalid_request",
      );
    }
    const input = parsed.data;
    const who = await this.starter(request, input);
    try {
      this.admit(
        who.mode === "sign-in" ? this.starts.strangers : this.starts.known,
        visitorAddress,
      );
      return await this.sendTo(
        request,
        issuer,
        input.domain,
        who,
        visitorAddress,
      );
    } catch (error) {
      if (!(error instanceof BrainSignInError)) throw error;
      throw new BrainSignInError(
        `${error.message}. ${WITHOUT_BRAIN[who.mode]}`,
        error.status,
        error.reason,
      );
    }
  }

  private async starter(
    request: Request,
    input: z.output<typeof startRequestSchema>,
  ): Promise<SignInStarter> {
    if (input.mode === "join") {
      const { mode, setupToken } = input;
      return {
        mode,
        setupToken,
        // Back to the invitation, where they can still create a passkey.
        returnTo: `/setup?token=${encodeURIComponent(setupToken)}`,
        userId: await this.openInvitation(request, setupToken),
      };
    }
    const { mode } = input;
    const returnTo = safeRelativeReturnTo(input.returnTo ?? null);
    if (mode === "sign-in") return { mode, returnTo };
    const userId = await this.options.resolveSessionUserId(request);
    if (!userId) {
      throw new BrainSignInError(
        "Sign in to this brain before linking another one",
        401,
        "no_session",
      );
    }
    return { mode, returnTo, userId };
  }

  /** Before any lookup, request or audit entry a start would cause. */
  private admit(
    starts: AttemptLimiter,
    visitorAddress: string | undefined,
  ): void {
    if (starts.admit(visitorAddress)) return;
    throw new BrainSignInError(
      "Too many sign-ins were started. Try again in a few minutes",
      429,
      "rate_limited",
    );
  }

  private async openInvitation(
    request: Request,
    setupToken: string,
  ): Promise<string> {
    const invitation = await this.options.invitations.open(request, setupToken);
    if ("userId" in invitation) return invitation.userId;
    throw new BrainSignInError(invitation.refused, 400, "invalid_invitation");
  }

  private async sendTo(
    request: Request,
    issuer: string,
    domain: string,
    who: SignInStarter,
    visitorAddress: string | undefined,
  ): Promise<{ location: string; cookie: string }> {
    const otherIssuer = issuerFromDomain(domain);
    if (!otherIssuer) {
      throw new BrainSignInError(
        `${domain} is not a brain's domain`,
        400,
        "invalid_domain",
      );
    }
    if (otherIssuer === issuer) {
      throw new BrainSignInError("That is this brain", 400, "same_brain");
    }
    // A signed-out visitor can only send this brain to a brain someone here
    // linked, so the login page cannot make it fetch arbitrary hosts.
    if (
      who.mode === "sign-in" &&
      !(await this.options.hasLinkedIssuer(otherIssuer))
    ) {
      await this.options.recordFailure(
        "unlinked_issuer",
        otherIssuer,
        visitorAddress,
      );
      throw new BrainSignInError(
        `No account on this brain is linked to ${new URL(otherIssuer).host}`,
        400,
        "unlinked_issuer",
      );
    }

    const { endpoints, saysWho } = await this.discovery(otherIssuer);
    const binding = randomToken();
    const state = randomToken();
    const nonce = randomToken();
    const codeVerifier = randomToken();
    this.prune();
    this.pending.set(state, {
      ...who,
      issuer: otherIssuer,
      bindingHash: sha256(binding),
      codeVerifier,
      nonce,
      clientId: clientId(issuer),
      redirectUri: redirectUri(issuer),
      endpoints,
      saysWho,
      expiresAt: this.now() + PENDING_TTL_SECONDS * 1000,
    });

    const location = new URL(endpoints.authorization);
    location.search = new URLSearchParams({
      response_type: "code",
      client_id: clientId(issuer),
      redirect_uri: redirectUri(issuer),
      scope: SIGN_IN_SCOPE,
      state,
      nonce,
      code_challenge: sha256(codeVerifier),
      code_challenge_method: "S256",
    }).toString();
    return {
      location: location.toString(),
      cookie: bindingCookie(binding, isSecureRequest(request)),
    };
  }

  /** The other brain's answer: link the account, or sign the person in. */
  async callback(
    request: Request,
    visitorAddress?: string,
  ): Promise<BrainSignInOutcome> {
    const url = new URL(request.url);
    const state = url.searchParams.get("state") ?? "";
    this.prune();
    const pending = this.pending.get(state);
    const clear = [bindingCookie("", isSecureRequest(request), 0)];
    if (!pending) {
      await this.options.recordFailure(
        "invalid_state",
        undefined,
        visitorAddress,
      );
      return failure(
        "This sign-in link expired or was not started here. Try again, sign in with your passkey, or open your invitation link again.",
        undefined,
        "/",
        clear,
      );
    }
    const fail = async (
      reason: string,
      message: string,
    ): Promise<BrainSignInOutcome> => {
      await this.options.recordFailure(reason, pending.issuer, visitorAddress);
      return failure(message, pending.mode, pending.returnTo, clear);
    };
    const otherHost = new URL(pending.issuer).host;

    const binding = getCookie(
      request.headers.get("cookie"),
      hostCookieName(BINDING_COOKIE, isSecureRequest(request)),
    );
    if (!binding || sha256(binding) !== pending.bindingHash) {
      // The other brain knows the state too. Whoever comes without the cookie
      // is told nothing of what was started, and spoils nothing of it.
      await this.options.recordFailure(
        "invalid_binding",
        pending.issuer,
        visitorAddress,
      );
      return failure(
        "This sign-in was started in another browser. Try again here, or sign in with your passkey.",
        undefined,
        "/",
        [],
      );
    }
    // Single use: a state is gone once its person is back.
    this.pending.delete(state);
    // An answer of another brain would have its code sent to this one.
    const answeredBy = url.searchParams.get("iss");
    if (answeredBy !== null ? answeredBy !== pending.issuer : pending.saysWho) {
      return fail(
        "wrong_issuer",
        `${otherHost} could not be verified. Try again, ${TRY_AGAIN[pending.mode]}.`,
      );
    }
    const error = url.searchParams.get("error");
    if (error) {
      return fail(
        `declined:${error.slice(0, 64)}`,
        `${otherHost} did not sign you in${error === "access_denied" ? ": the sign-in was declined" : ""}.`,
      );
    }
    const code = url.searchParams.get("code");
    if (!code) {
      return fail("missing_code", `${otherHost} sent no sign-in back.`);
    }

    let account: LinkedBrainAccount;
    try {
      account = await this.exchange(pending, code, visitorAddress);
    } catch (exchangeError) {
      return fail(
        exchangeError instanceof BrainSignInError
          ? exchangeError.reason
          : "exchange_failed",
        `${otherHost} could not be verified. Try again, ${TRY_AGAIN[pending.mode]}.`,
      );
    }

    if (pending.mode === "join")
      return this.join(request, pending, account, clear, visitorAddress);

    if (pending.mode === "link") {
      const userId = await this.options.resolveSessionUserId(request);
      if (!userId || userId !== pending.userId) {
        return fail(
          "session_changed",
          "You are no longer signed in as the person who started the link.",
        );
      }
      // One account there belongs to one person here. A removed link frees
      // the account, so only a current holder refuses.
      const holder = await this.options.resolveLinked(
        account.issuer,
        account.subject,
      );
      const alreadyLinked = (): Promise<BrainSignInOutcome> =>
        fail(
          "already_linked",
          `This ${otherHost} account is already linked to another account here.`,
        );
      if ("userId" in holder && holder.userId !== userId) {
        return alreadyLinked();
      }
      try {
        await this.options.link(userId, account);
      } catch {
        // Refused by the store: held by a person here who is not active.
        if ("refused" in holder && holder.refused === "inactive") {
          return alreadyLinked();
        }
        return fail(
          "link_failed",
          `Your ${otherHost} account could not be linked. Try again, or ask an admin.`,
        );
      }
      await this.syncMatrixAccount(userId, account);
      return { ok: true, location: pending.returnTo, cookies: clear };
    }

    const linked = await this.options.resolveLinked(
      account.issuer,
      account.subject,
    );
    const unlinked = (): Promise<BrainSignInOutcome> =>
      fail(
        "unlinked",
        `This ${otherHost} account is not linked to an account here.`,
      );
    if ("refused" in linked) {
      return linked.refused === "inactive"
        ? fail("inactive", "Your account on this brain is not active.")
        : unlinked();
    }
    // Each sign-in brings it up to date: the link may be older than the
    // account there.
    await this.syncMatrixAccount(linked.userId, account);
    const session = await this.options.createSession(
      linked.userId,
      account,
      request,
    );
    if (!session) return unlinked();
    return {
      ok: true,
      location: pending.returnTo,
      cookies: [...clear, session.cookie],
    };
  }

  /** The invitation, looked at again: much can happen while they were away. */
  private async join(
    request: Request,
    { setupToken, returnTo, userId }: JoinStarter,
    account: LinkedBrainAccount,
    clear: string[],
    visitorAddress: string | undefined,
  ): Promise<BrainSignInOutcome> {
    const { invitations, resolveLinked, recordFailure } = this.options;
    const host = new URL(account.issuer).host;
    const fail = async (
      reason: string,
      message: string,
    ): Promise<BrainSignInOutcome> => {
      await recordFailure(reason, account.issuer, visitorAddress);
      return failure(message, "join", returnTo, clear);
    };
    const invitation = await invitations.open(request, setupToken);
    if ("refused" in invitation) {
      await recordFailure("invalid_invitation", account.issuer, visitorAddress);
      // It leads nowhere any more, so neither does the page.
      return failure(`${invitation.refused}.`, undefined, "/", clear);
    }
    const holder = await resolveLinked(account.issuer, account.subject);
    if ("userId" in holder && holder.userId !== userId)
      return fail(
        "already_linked",
        `This ${host} account already belongs to someone else here.`,
      );
    try {
      await invitations.accept(setupToken, userId, account);
    } catch {
      return fail(
        "join_failed",
        `Your ${host} account could not be used here. Create a passkey instead, or ask an admin.`,
      );
    }
    await this.syncMatrixAccount(userId, account);
    const session = await this.options.createSession(userId, account, request);
    if (!session)
      return fail("join_failed", "Your account on this brain is not active.");
    return {
      ok: true,
      location: invitations.homePath(),
      cookies: [...clear, session.cookie],
    };
  }

  private async syncMatrixAccount(
    userId: string,
    account: LinkedBrainAccount,
  ): Promise<void> {
    if (account.matrixUserId === undefined) return;
    const matrix = matrixAccountFrom(account.issuer, account.matrixUserId);
    if ("ignored" in matrix) {
      await this.options.recordMatrixIgnored(
        matrix.ignored,
        userId,
        account.issuer,
      );
      return;
    }
    await this.options.linkMatrixAccount(userId, account, matrix.matrixUserId);
  }

  /**
   * A brain's configuration, read once for the starts that come close
   * together. One that could not be read is not asked again at once either.
   */
  private discovery(issuer: string): Promise<Discovery> {
    const now = this.now();
    const known = this.discovered.get(issuer);
    if (known && known.expiresAt > now) return known.answer;
    const entry = {
      expiresAt: now + DISCOVERY_TTL_MS,
      answer: this.discover(issuer).catch((error: unknown) => {
        entry.expiresAt = this.now() + DISCOVERY_FAILURE_TTL_MS;
        throw error;
      }),
    };
    this.discovered.delete(issuer);
    this.discovered.set(issuer, entry);
    const oldest = this.discovered.keys().next();
    if (this.discovered.size > DISCOVERY_MAX_ENTRIES && !oldest.done) {
      this.discovered.delete(oldest.value);
    }
    return entry.answer;
  }

  private async discover(issuer: string): Promise<Discovery> {
    const response = await this.request(
      `${issuer}/.well-known/openid-configuration`,
      { method: "GET", headers: { accept: "application/json" } },
    );
    const metadata = discoverySchema.safeParse(
      await readBoundedJson(response, MAX_RESPONSE_BYTES),
    );
    if (!response.ok || !metadata.success || metadata.data.issuer !== issuer) {
      throw new BrainSignInError(
        `${new URL(issuer).host} could not be reached as a brain`,
        400,
        "discovery_failed",
      );
    }
    const endpoints: BrainEndpoints = {
      authorization: metadata.data.authorization_endpoint,
      token: metadata.data.token_endpoint,
      jwks: metadata.data.jwks_uri,
      revocation: metadata.data.revocation_endpoint,
    };
    // Every endpoint lives at the brain the person named, so a brain cannot
    // point this one at another host.
    const sameOrigin = Object.values(endpoints).every(
      (endpoint) =>
        endpoint === undefined || new URL(endpoint).origin === issuer,
    );
    if (!sameOrigin) {
      throw new BrainSignInError(
        `${new URL(issuer).host} could not be reached as a brain`,
        400,
        "discovery_failed",
      );
    }
    return {
      endpoints,
      saysWho:
        metadata.data.authorization_response_iss_parameter_supported ?? false,
    };
  }

  private async exchange(
    pending: RoundTrip,
    code: string,
    visitorAddress: string | undefined,
  ): Promise<LinkedBrainAccount> {
    const tokenResponse = await this.request(pending.endpoints.token, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: pending.clientId,
        code,
        redirect_uri: pending.redirectUri,
        code_verifier: pending.codeVerifier,
      }).toString(),
    });
    const tokens = tokenResponseSchema.safeParse(
      await readBoundedJson(tokenResponse, MAX_RESPONSE_BYTES),
    );
    if (!tokenResponse.ok || !tokens.success) {
      throw new BrainSignInError("No ID token", 400, "token_failed");
    }
    // This brain keeps nothing from the other brain but the claim.
    await this.revoke(pending, tokens.data.refresh_token, visitorAddress);

    const jwksResponse = await this.request(pending.endpoints.jwks, {
      method: "GET",
      headers: { accept: "application/json" },
    });
    const jwks = jwksSchema.safeParse(
      await readBoundedJson(jwksResponse, MAX_RESPONSE_BYTES),
    );
    if (!jwksResponse.ok || !jwks.success) {
      throw new BrainSignInError("No signing keys", 400, "jwks_failed");
    }
    let claims: z.output<typeof idTokenClaimsSchema>;
    try {
      const { payload } = await jwtVerify(
        tokens.data.id_token,
        createLocalJWKSet(jwks.data),
        {
          issuer: pending.issuer,
          audience: pending.clientId,
          algorithms: ["ES256"],
          // Present, not only valid when present: a token without an expiry
          // or a nonce is refused.
          requiredClaims: ["exp", "iat", "sub", "nonce"],
          currentDate: new Date(this.now()),
        },
      );
      claims = idTokenClaimsSchema.parse(payload);
    } catch {
      throw new BrainSignInError("Invalid ID token", 400, "invalid_id_token");
    }
    if (claims.nonce !== pending.nonce) {
      throw new BrainSignInError("Invalid nonce", 400, "invalid_nonce");
    }
    const host = new URL(pending.issuer).host;
    return {
      issuer: pending.issuer,
      subject: claims.sub,
      label: claims.preferred_username
        ? `${claims.preferred_username}@${host}`
        : host,
      matrixUserId: claims[MATRIX_USER_ID_CLAIM],
    };
  }

  private async revoke(
    pending: RoundTrip,
    refreshToken: string | undefined,
    visitorAddress: string | undefined,
  ): Promise<void> {
    if (!refreshToken || !pending.endpoints.revocation) return;
    try {
      await this.request(pending.endpoints.revocation, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          token: refreshToken,
          token_type_hint: "refresh_token",
          client_id: pending.clientId,
        }).toString(),
      });
    } catch {
      // The other brain's refresh token lapses on its own; the sign-in stands.
      await this.options.recordFailure(
        "revoke_failed",
        pending.issuer,
        visitorAddress,
      );
    }
  }

  /**
   * A request to another brain: to a public address, without redirects, and
   * sent to the address the check found, never to a fresh lookup of the name.
   */
  private async request(url: string, init: RequestInit): Promise<Response> {
    const target = new URL(url);
    const checked = await this.checkPublic(target);
    try {
      return await connectToChecked(
        checked,
        {
          ...init,
          redirect: "manual",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
        this.network.fetch,
      );
    } catch {
      throw new BrainSignInError(
        `${target.host} could not be reached`,
        400,
        "unreachable",
      );
    }
  }

  private async checkPublic(target: URL): Promise<CheckedPublicUrl> {
    try {
      return await checkPublicHttpsUrl(target, async (hostname) =>
        (await this.network.resolveAddresses(hostname)).map(
          ({ address }) => address,
        ),
      );
    } catch (error) {
      throw new BrainSignInError(
        error instanceof UnsafePublicResourceError
          ? `${target.host} is not on the public internet`
          : `${target.host} could not be reached`,
        400,
        error instanceof UnsafePublicResourceError
          ? "private_destination"
          : "unreachable",
      );
    }
  }

  /** Ends what a person started here and has not come back from. */
  endPendingFor(userId: string): void {
    for (const [state, pending] of this.pending) {
      if (pending.mode !== "sign-in" && pending.userId === userId)
        this.pending.delete(state);
    }
  }

  private prune(): void {
    const now = this.now();
    for (const [state, pending] of this.pending) {
      if (pending.expiresAt <= now) this.pending.delete(state);
    }
  }
}

function failure(
  message: string,
  mode: BrainSignInMode | undefined,
  returnTo: string,
  cookies: string[],
): BrainSignInOutcome {
  return { ok: false, message, mode, returnTo, cookies };
}

export function clientId(issuer: string): string {
  return `${issuer}${BRAIN_SIGN_IN_CLIENT_PATH}`;
}

function redirectUri(issuer: string): string {
  return `${issuer}${BRAIN_SIGN_IN_CALLBACK_PATH}`;
}

/** The issuer of the brain at a domain a person typed, or none. */
export function issuerFromDomain(domain: string): string | undefined {
  const trimmed = domain.trim().toLowerCase();
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//u.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  if (!URL.canParse(withScheme)) return undefined;
  const url = new URL(withScheme);
  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    (url.pathname !== "/" && url.pathname !== "") ||
    url.search !== "" ||
    url.hash !== "" ||
    !url.hostname.includes(".")
  ) {
    return undefined;
  }
  return url.origin;
}

function bindingCookie(value: string, secure: boolean, maxAge = 600): string {
  return `${hostCookieName(BINDING_COOKIE, secure)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

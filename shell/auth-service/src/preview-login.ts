import { randomUUID } from "node:crypto";
import { previewLoginAdmits } from "@brains/contracts";
import { nowSeconds } from "@brains/utils/date";
import { htmlResponse, safeRelativeReturnTo } from "./http-responses";
import { renderPreviewAdminsOnlyPage } from "./pages";
import { getCookie } from "./host-cookies";
import type { AuthSessionRecord } from "./session-store";
import { hashToken } from "./token-hash";
import type { AuthUserRole } from "./user-store";

export const PREVIEW_LOGIN_PATH = "/auth/preview";
const LOCAL_PREVIEW_HOST = "preview.localhost";
const LOGIN_SECONDS = 5 * 60;
const CODE_SECONDS = 60;
const MAX_ENTRIES = 1024;

interface Pending {
  browserHash: string;
  returnTo: string;
  expiresAt: number;
}

type Session = Pick<AuthSessionRecord, "id" | "expiresAt">;
interface Code extends Pending {
  session: Session;
}

/** Drafts are for admins. A member holds an active session of another role. */
export type PreviewAccess = "admin" | "member";

export function previewAccess(role: AuthUserRole): PreviewAccess {
  return previewLoginAdmits(role) ? "admin" : "member";
}

interface PreviewLoginOptions {
  issuer: string;
  previewUrl: string | undefined;
  activeSession: (
    request: Request,
  ) => Promise<{ session: Session; access: PreviewAccess } | undefined>;
  /** Read afresh for every decision: undefined once the session or account ends. */
  sessionAccess: (sessionId: string) => Promise<PreviewAccess | undefined>;
  now?: () => number;
}

function redirect(location: string, cookie?: string): Response {
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      ...(cookie && { "Set-Cookie": cookie }),
    },
  });
}

function refused(
  status = 400,
  message = "Preview login unavailable. Reopen the preview to try again.",
): Response {
  return new Response(message, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

/** A clear stop for a signed-in member, never another trip through login. */
function adminsOnly(siteHref: string, signInAgainPath?: string): Response {
  const response = htmlResponse(
    (nonce) => renderPreviewAdminsOnlyPage(nonce, siteHref, signInAgainPath),
    403,
  );
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

// Only configured destinations, never a request host or a return URL. Local
// passkeys belong to localhost even when the test brain has a deploy domain.
function previewOrigin(options: PreviewLoginOptions): URL | undefined {
  const issuer = new URL(options.issuer);
  if (["localhost", "127.0.0.1", "[::1]"].includes(issuer.hostname)) {
    issuer.hostname = LOCAL_PREVIEW_HOST;
    return issuer;
  }
  if (!options.previewUrl || issuer.protocol !== "https:") return undefined;
  const preview = new URL(options.previewUrl);
  return preview.protocol === "https:" && preview.origin !== issuer.origin
    ? preview
    : undefined;
}

/**
 * Studio frames the preview. A deployed brain's two hosts are one site, but to
 * a browser localhost and preview.localhost are two, and a cross-site frame
 * neither keeps nor sends a Lax cookie.
 */
function inCrossSiteFrame(request: Request, preview: URL): boolean {
  return (
    preview.hostname === LOCAL_PREVIEW_HOST &&
    request.headers.get("sec-fetch-dest") === "iframe"
  );
}

function matchesHost(request: Request, origin: URL): boolean {
  return (
    (request.headers.get("host") ?? new URL(request.url).host).toLowerCase() ===
    origin.host
  );
}

/** Independent bounds keep anonymous starts from evicting signed-in readers.
 * Only hashes are kept. Restarting the process just repeats the handoff. */
function issue<T>(store: Map<string, T>, value: T): string {
  if (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  const secret = randomUUID();
  store.set(hashToken(secret), value);
  return secret;
}

export class PreviewLogin {
  private readonly pending = new Map<string, Pending>();
  private readonly codes = new Map<string, Code>();
  private readonly grants = new Map<string, Session>();
  private readonly preview: URL | undefined;
  private readonly options: PreviewLoginOptions;
  private readonly now: () => number;
  private readonly cookieName: string;

  constructor(options: PreviewLoginOptions) {
    this.options = options;
    this.preview = previewOrigin(options);
    this.now = options.now ?? nowSeconds;
    this.cookieName =
      this.preview?.protocol === "https:"
        ? "__Host-brains_preview"
        : "brains_preview";
  }

  /**
   * In the local frame the cookie is `Partitioned`: the browser keeps it for
   * this preview inside this Studio, and sends it to no other embedder. That
   * needs `Secure`, which Chrome takes from plain http://localhost. A browser
   * that does not is told so by the refusal in {@link authorize}.
   */
  private cookie(token: string, seconds: number, crossSite: boolean): string {
    const cookie = `${this.cookieName}=${token}; Path=/; HttpOnly; `;
    if (crossSite)
      return `${cookie}SameSite=None; Max-Age=${seconds}; Secure; Partitioned`;
    const secure = this.preview?.protocol === "https:" ? "; Secure" : "";
    return `${cookie}SameSite=Lax; Max-Age=${seconds}${secure}`;
  }

  /** Runs only on the production auth route. The ordinary passkey page returns
   * here with a relative path. Neither the draft URL nor a cookie crosses hosts. */
  async approve(request: Request, issuer: string): Promise<Response> {
    if (
      !this.preview ||
      issuer !== this.options.issuer ||
      !matchesHost(request, new URL(issuer))
    )
      return refused(403);
    const state = new URL(request.url).searchParams.get("state");
    if (!state) return refused();
    const key = hashToken(state);
    const pending = this.pending.get(key);
    if (!pending || pending.expiresAt <= this.now()) return refused();
    const back = `${PREVIEW_LOGIN_PATH}?state=${state}`;
    const active = await this.options.activeSession(request);
    if (!active)
      return redirect(`/login?return_to=${encodeURIComponent(back)}`);
    // Unclaimed, so signing out and back in as an admin still returns here.
    if (active.access !== "admin") return adminsOnly("/", back);
    const { session } = active;
    // Claim after the asynchronous check, before minting the one-use code.
    if (!this.pending.delete(key) || pending.expiresAt <= this.now())
      return refused();
    const code = issue(this.codes, {
      ...pending,
      session: { id: session.id, expiresAt: session.expiresAt },
      expiresAt: Math.min(this.now() + CODE_SECONDS, session.expiresAt),
    });
    return redirect(`${this.preview.origin}${PREVIEW_LOGIN_PATH}?code=${code}`);
  }

  /** Null admits this request, never a production route or a second request. */
  async authorize(request: Request): Promise<Response | null> {
    if (!this.preview) return refused(503);
    if (!matchesHost(request, this.preview)) return refused(403);
    const url = new URL(request.url);
    const token = getCookie(request.headers.get("cookie"), this.cookieName);
    const browserHash = token && hashToken(token);
    const crossSite = inCrossSiteFrame(request, this.preview);
    if (url.pathname === PREVIEW_LOGIN_PATH) {
      const code = url.searchParams.get("code");
      if (request.method !== "GET" || !code) return refused();
      if (!browserHash)
        return crossSite
          ? refused(
              400,
              "This browser does not keep the local preview signed in inside Studio. Choose Open preview to see it in a tab.",
            )
          : refused();
      const key = hashToken(code);
      const handoff = this.codes.get(key);
      if (handoff?.browserHash !== browserHash) return refused();
      this.codes.delete(key);
      if (handoff.expiresAt <= this.now()) return refused();
      const access = await this.options.sessionAccess(handoff.session.id);
      if (!access || handoff.expiresAt <= this.now()) return refused();
      if (access !== "admin") return adminsOnly(`${this.options.issuer}/`);
      const grant = issue(this.grants, handoff.session);
      return redirect(
        handoff.returnTo,
        this.cookie(grant, handoff.session.expiresAt - this.now(), crossSite),
      );
    }
    if (browserHash) {
      const grant = this.grants.get(browserHash);
      const access = grant && (await this.options.sessionAccess(grant.id));
      if (grant && access && grant.expiresAt > this.now()) {
        if (access === "admin") return null;
        this.grants.delete(browserHash);
        return adminsOnly(`${this.options.issuer}/`);
      }
      this.grants.delete(browserHash);
    }
    if (request.method !== "GET") return refused(401);
    const verifier = randomUUID();
    const state = issue(this.pending, {
      browserHash: hashToken(verifier),
      returnTo: safeRelativeReturnTo(url.pathname + url.search),
      expiresAt: this.now() + LOGIN_SECONDS,
    });
    return redirect(
      `${this.options.issuer}${PREVIEW_LOGIN_PATH}?state=${state}`,
      this.cookie(verifier, LOGIN_SECONDS, crossSite),
    );
  }
}

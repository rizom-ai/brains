import { randomBytes, randomInt } from "node:crypto";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import {
  isLoopbackIssuer,
  type WebRouteDefinition,
  type WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { sha256Hex } from "@brains/utils/hash";
import {
  MAIL_FONT,
  MAIL_INK,
  MAIL_MUTED,
  mailHeaderRow,
  renderMailFrame,
} from "@brains/utils/mail-frame";
import type { CountedNetwork } from "@brains/utils/network";
import { escapeHtml } from "@brains/utils/string-utils";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import {
  listAfterChoice,
  listMachine,
  type ListState,
} from "./newsletter-list-machine";
import { EDITOR_PAGE_PATH, MINE_PATH, PASTE_PAGE_PATH } from "./state";
import { HourlyCount, answer, visitorNetwork, visitorUrl } from "./visitors";

/** Where a visitor asks for a link (POST), and asks whether they may draw (GET). */
export const ACCESS_PATH: string = `${PASTE_PAGE_PATH}/draw/access`;
/** Where the link in the mail leads (GET), and its page's button (a form's POST). */
export const VERIFY_PATH: string = `${PASTE_PAGE_PATH}/draw/verify`;
/** Where the visitor lands after the link: the editor, saying how it went. */
const EDITOR_PATH = EDITOR_PAGE_PATH;
/** Where a visitor asks for a link to sign in with (a form's POST). */
export const SIGN_IN_PATH: string = `${PASTE_PAGE_PATH}/signin`;
/** Where a sign-in link leads (GET), and its page's button (a form's POST). */
export const SIGN_IN_VERIFY_PATH: string = `${PASTE_PAGE_PATH}/signin/verify`;
/** Where a browser that asked for a sign-in link signs in with the code from the mail (a form's POST). */
export const SIGN_IN_CODE_PATH: string = `${PASTE_PAGE_PATH}/signin/code`;
/** Where the editor that asked for a drawing link verifies with the code from the mail (POST). */
export const DRAW_CODE_PATH: string = `${PASTE_PAGE_PATH}/draw/code`;
/** Where a browser signs out (a form's POST). */
export const SIGN_OUT_PATH: string = `${PASTE_PAGE_PATH}/signout`;

/** How many pieces and strips one address may have drawn in a UTC day. */
export const DRAWS_PER_DAY = 5;
/**
 * How many links an hour may have. Each is a mail to an address anybody can
 * type, so the brain's own limit keeps what its mail costs, and how its
 * sender is trusted, in hand. Only a small part of it goes to networks that
 * had a link already: a few of them cannot take the hour from everyone.
 */
export const LINK_LIMITS: {
  /** To one network. */
  readonly perAskerPerHour: number;
  /** To one address: no flooding an inbox. */
  readonly perAddressPerHour: number;
  /** From the brain, to everyone. */
  readonly brainPerHour: number;
  /** Of the brain's: to networks that had one this hour, and to visitors it cannot tell apart, together. */
  readonly againPerHour: number;
} = {
  perAskerPerHour: 5,
  perAddressPerHour: 3,
  brainPerHour: 300,
  againPerHour: 60,
};
/** What a link is for: drawing (with the newsletter's choice) or signing in to edit. */
export type LinkPurpose = "draw" | "sign-in";
const LINK_LIFE_MS: Readonly<Record<LinkPurpose, number>> = {
  draw: 30 * 60_000,
  "sign-in": 15 * 60_000,
};
/** How many wrong codes void a link. */
export const CODE_TRIES = 5;
/** How many codes one network may try in an hour. */
export const CODE_TRIES_PER_HOUR = 20;
const CODE = /^\d{6}$/;
const PENDING = "ps_pending";
const KEY = /^[a-f0-9]{64}$/;
const DRAWER_LIFE_S = 90 * 86_400;
const DRAWER = "ps_drawer";
const DAY = 86_400_000;

/**
 * What the visitor is told when they leave their email, kept with their
 * choice as the evidence of it. A new wording gets a new version.
 */
export const CONSENT_NOTICE: {
  readonly version: string;
  readonly text: string;
} = {
  version: "2026-12-10",
  text: "We'll send occasional news about Paperstage.",
};

const linkSchema = z.object({
  email: z.string(),
  news: z.boolean(),
  expiresAt: z.number(),
  purpose: z.enum(["draw", "sign-in"]).default("draw"),
  /** The paperstage to edit once signed in, by its key. */
  edit: z.string().regex(KEY).optional(),
  /** The mailed code, hashed with the link's key; and the wrong ones tried. */
  codeHash: z.string().optional(),
  tries: z.number().int().default(0),
});
/** The link a browser that asked for one waits on, by its pending cookie's hash. */
const pendingSchema = z.object({ link: z.string() });
type Link = z.output<typeof linkSchema>;
/** A signed-in browser: whose address, the address itself (to claim with), and until when. */
const drawerSchema = z.object({
  person: z.string(),
  email: z.string().optional(),
  expiresAt: z.number(),
});
const listStateSchema: z.ZodType<ListState> = z.enum(listMachine.states);
const personSchema = z.object({
  revision: z.number().int(),
  email: z.string(),
  verifiedAt: z.number(),
  consent: z.object({
    at: z.string(),
    notice: z.string(),
    choice: z.enum(["news", "no-news"]),
  }),
  list: listStateSchema,
  /** The UTC day, as days since 1970, and what was drawn on it. */
  day: z.number().int(),
  drawn: z.number().int(),
});
type Person = z.output<typeof personSchema>;

/** A change to the newsletter's list. */
export interface ListChange {
  action: "subscribe" | "unsubscribe";
  email: string;
  /** The reader opened a link mailed to the address, so it is their own. */
  confirmed?: true;
}

/** How a change went: done, waiting for the reader to confirm by mail,
 * refused, or no list on this brain. */
export type ListChangeResult = "done" | "confirming" | "failed" | "unavailable";

/** What drawing by email takes: state, the brain's mail, and its newsletter. */
export interface AccessRuntime {
  readonly state: Pick<IRuntimeStateNamespace, "scoped">;
  /** The brain's own addresses, as configured: the only ones a link may lead to. */
  readonly origins: readonly string[];
  /** Mail the visitor their link and its code: sent, or not sendable from this brain. */
  sendLink(
    email: string,
    link: string,
    purpose: LinkPurpose,
    code: string,
  ): Promise<"sent" | "unavailable">;
  /** Change the newsletter's list. */
  changeList(change: ListChange): Promise<ListChangeResult>;
  /** The page that refuses to sign in at `asked`, an address open to being read on the way. */
  insecurePage(asked: string): Response;
  /** The page a link opens: a button that posts its `token` to `path`. */
  linkPage(purpose: LinkPurpose, path: string, token: string): Response;
  /** A browser was signed in, by the link or by the code: counted, nothing more. */
  signedIn?(how: "link" | "code"): Promise<void>;
}

/** Who drew or signed in, by their address, as the brain keeps them: never logged. */
export const personKey = (email: string): string =>
  sha256Hex(email.trim().toLowerCase());

/**
 * Drawing behind an email, and signing in by email to edit. A visitor leaves
 * their address and gets a link; its button, once, sets an opaque cookie that
 * signs this browser in as that address for 90 days. A link to draw also
 * keeps the newsletter's choice, and lets the browser draw five pieces or
 * strips a day per address; a link to sign in only signs in. Unless they tick No news,
 * the address joins the newsletter; the choice and the notice they saw are
 * kept. Links and drawers are stored hashed; everything lives in the brain's
 * runtime state, so a restart forgets nothing and every process agrees.
 */
export class DrawAccess {
  private readonly runtime: AccessRuntime;
  private readonly now: () => number;
  private readonly links: IRuntimeStateStore<Link>;
  private readonly pending: IRuntimeStateStore<z.output<typeof pendingSchema>>;
  private readonly codeTries: HourlyCount;
  private readonly drawers: IRuntimeStateStore<z.output<typeof drawerSchema>>;
  private readonly people: IRuntimeStateStore<Person>;
  private readonly networks: HourlyCount;
  private readonly addresses: HourlyCount;
  private readonly brain: HourlyCount;
  private readonly firsts: HourlyCount;
  private readonly again: HourlyCount;

  constructor(runtime: AccessRuntime, now: () => number = Date.now) {
    this.runtime = runtime;
    this.now = now;
    const { state } = runtime;
    this.links = state.scoped({
      namespace: "paperstage-draw-links",
      schema: linkSchema,
    });
    this.pending = state.scoped({
      namespace: "paperstage-link-pending",
      schema: pendingSchema,
    });
    this.codeTries = new HourlyCount(
      state,
      "paperstage-code-tries",
      {
        perAskerPerHour: CODE_TRIES_PER_HOUR,
        // Every try of every link they can have mailed in an hour.
        togetherPerHour: CODE_TRIES * LINK_LIMITS.againPerHour,
      },
      now,
    );
    this.drawers = state.scoped({
      namespace: "paperstage-drawers",
      schema: drawerSchema,
    });
    this.people = state.scoped({
      namespace: "paperstage-draw-people",
      schema: personSchema,
    });
    this.networks = new HourlyCount(
      state,
      "paperstage-draw-link-asks",
      {
        perAskerPerHour: LINK_LIMITS.perAskerPerHour,
        togetherPerHour: LINK_LIMITS.againPerHour,
      },
      now,
    );
    this.addresses = new HourlyCount(
      state,
      "paperstage-draw-link-addresses",
      { perAskerPerHour: LINK_LIMITS.perAddressPerHour },
      now,
    );
    this.brain = new HourlyCount(
      state,
      "paperstage-draw-link-brain",
      { perAskerPerHour: LINK_LIMITS.brainPerHour },
      now,
    );
    this.firsts = new HourlyCount(
      state,
      "paperstage-draw-link-firsts",
      { perAskerPerHour: 1 },
      now,
    );
    this.again = new HourlyCount(
      state,
      "paperstage-draw-link-again",
      { perAskerPerHour: LINK_LIMITS.againPerHour },
      now,
    );
  }

  /** The one route of its own: `POST /paperstage/draw/access`. The paste
   * page's route hands on the GETs under `draw/`. */
  requestRoute(): WebRouteDefinition {
    return {
      path: ACCESS_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) => this.requestLink(request, transport),
    };
  }

  /** `POST /paperstage/draw/code` `{code}`: the drawing link's code, from the editor that asked. */
  codeRoute(): WebRouteDefinition {
    return {
      path: DRAW_CODE_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) => this.useCode(request, transport, "draw"),
    };
  }

  /**
   * Asking for a link to sign in, using it or one to draw, signing in with
   * its code, and signing out: each a plain form's POST.
   */
  signInRoutes(): WebRouteDefinition[] {
    const post = (
      path: string,
      handler: WebRouteDefinition["handler"],
    ): WebRouteDefinition => ({
      path,
      method: "POST",
      public: true,
      preview: true,
      handler,
    });
    return [
      post(SIGN_IN_CODE_PATH, (request, transport) =>
        this.useCode(request, transport, "sign-in"),
      ),
      post(SIGN_IN_PATH, (request, transport) =>
        this.requestSignIn(request, transport),
      ),
      post(SIGN_IN_VERIFY_PATH, (request, transport) =>
        this.verify(request, "sign-in", transport),
      ),
      post(VERIFY_PATH, (request, transport) =>
        this.verify(request, "draw", transport),
      ),
      post(SIGN_OUT_PATH, (request, transport) =>
        this.signOut(request, transport),
      ),
    ];
  }

  /**
   * The answer to signing in at an address where it cannot work: plain http
   * anywhere but on this machine. The browser would drop the sign-in's
   * cookie, and a link or code could be read on the way, so none is mailed
   * and none is taken; one already mailed stays good at the secure address.
   */
  refuseInsecure(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Response | undefined {
    const url = visitorUrl(request, transport);
    return url.protocol === "https:" || isThisMachine(url)
      ? undefined
      : this.runtime.insecurePage(url.origin);
  }

  /** `POST /paperstage/draw/access` `{email, news}`: mail a link, if the limits allow. */
  async requestLink(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, ACCESS_PATH);
    if (network instanceof Response) return network;
    if (this.refuseInsecure(request, transport))
      return answer(403, { error: "insecure" });
    const body: unknown = await request.json().catch(() => null);
    const asked = z
      .object({ email: z.email().max(254), news: z.boolean() })
      .safeParse(body);
    if (!asked.success) return answer(400, { error: "invalid-email" });
    const sent = await this.mailLink(request, transport, network, {
      email: asked.data.email.trim(),
      news: asked.data.news,
      purpose: "draw",
    });
    if (sent === "denied") return answer(403, { error: "denied" });
    if (sent === "rate-limited") return answer(429, { error: "rate-limited" });
    if (sent === "unavailable") return answer(503, { error: "unavailable" });
    const accepted = answer(202, { status: "sent" });
    accepted.headers.set("Set-Cookie", sent.cookie);
    return accepted;
  }

  /**
   * `POST /paperstage/signin` `email[, edit]`: mail a link to sign in, and
   * on to My paperstages, which says to check the inbox. It says so whether
   * or not the address keeps any paperstage.
   */
  async requestSignIn(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, SIGN_IN_PATH);
    if (network instanceof Response) return network;
    const insecure = this.refuseInsecure(request, transport);
    if (insecure) return insecure;
    const form = new URLSearchParams(
      (await request.text().catch(() => "")).slice(0, 2048),
    );
    const edit = KEY.test(form.get("edit") ?? "")
      ? (form.get("edit") ?? undefined)
      : undefined;
    const email = z
      .email()
      .max(254)
      .safeParse(form.get("email")?.trim() ?? "");
    const mine = (query: string): Response =>
      see(`${MINE_PATH}?${query}${edit ? `&edit=${edit}` : ""}`);
    if (!email.success) return mine("error=invalid-email");
    const sent = await this.mailLink(request, transport, network, {
      email: email.data,
      news: false,
      purpose: "sign-in",
      ...(edit !== undefined && { edit }),
    });
    if (sent === "denied") return answer(403, { error: "denied" });
    if (typeof sent === "object")
      return see(`${MINE_PATH}?sent=1`, { "Set-Cookie": sent.cookie });
    return mine(`error=${sent}`);
  }

  /** `POST /paperstage/signout`: this browser is no one again. */
  async signOut(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, SIGN_OUT_PATH);
    if (network instanceof Response) return network;
    const value = cookieOf(request, DRAWER);
    if (value) await this.drawers.delete(sha256Hex(value));
    return see(MINE_PATH, { "Set-Cookie": setCookie(request, DRAWER, "", 0) });
  }

  /**
   * Mail a link and its code, if the hour's limits allow: per network, per
   * address and for the brain. Sent, it comes with the cookie that lets the
   * browser that asked use the code instead of the link. The link leads to
   * the brain's own address the visitor asked at; a request that names any
   * other host is refused, or its sender would choose where the token goes.
   */
  private async mailLink(
    request: Request,
    transport: WebRouteTransportContext | undefined,
    network: CountedNetwork,
    link: {
      email: string;
      news: boolean;
      purpose: LinkPurpose;
      edit?: string;
    },
  ): Promise<{ cookie: string } | "denied" | "rate-limited" | "unavailable"> {
    const asked = visitorUrl(request, transport).origin;
    const origin = this.runtime.origins.find((own) => own === asked);
    if (!origin) return "denied";
    if (
      (await this.networks.count(network)) !== "allowed" ||
      (await this.addresses.count(personKey(link.email))) !== "allowed" ||
      !(await this.brainMails(network))
    )
      return "rate-limited";
    const token = randomBytes(24).toString("base64url");
    const key = sha256Hex(token);
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const life = LINK_LIFE_MS[link.purpose];
    await this.links.set(key, {
      ...link,
      expiresAt: this.now() + life,
      codeHash: codeHash(key, code),
      tries: 0,
    });
    const url = `${origin}${verifyPath(link.purpose)}?t=${token}`;
    const sent = await this.runtime
      .sendLink(link.email, url, link.purpose, code)
      .catch(() => "unavailable" as const);
    if (sent !== "sent") {
      await this.links.delete(key);
      return "unavailable";
    }
    const waiting = randomBytes(24).toString("base64url");
    await this.pending.set(sha256Hex(waiting), { link: key });
    return { cookie: setCookie(request, PENDING, waiting, life / 1000) };
  }

  /**
   * Count a mail to `network` in the brain's hour, if that has room: a first
   * one, or one of the few further ones. Visitors the brain cannot tell apart
   * have only the further ones: none of them can be known to be new.
   */
  private async brainMails(network: CountedNetwork): Promise<boolean> {
    const first =
      network.limited && (await this.firsts.count(network)) === "allowed";
    if (!first && (await this.again.count("brain")) !== "allowed") return false;
    return (await this.brain.count("brain")) === "allowed";
  }

  /**
   * `GET /paperstage/draw/verify?t=…` or `/paperstage/signin/verify?t=…`:
   * a link opened. It shows one button, and only the button uses the link:
   * mail scanners open every link they deliver, and one must not use it up,
   * sign itself in or choose the newsletter.
   */
  async openLink(
    request: Request,
    opened: LinkPurpose,
    transport?: WebRouteTransportContext,
  ): Promise<Response> {
    const insecure = this.refuseInsecure(request, transport);
    if (insecure) return insecure;
    const token = visitorUrl(request, transport).searchParams.get("t") ?? "";
    const link = await this.links.get(sha256Hex(token));
    return link && link.expiresAt > this.now()
      ? this.runtime.linkPage(opened, verifyPath(opened), token)
      : expired(opened);
  }

  /**
   * `POST` to the same `t`: the link, once. A link to draw goes back to
   * the editor; one to sign in to the paperstage it names, or My
   * paperstages. A link that does not work goes back where the path it was
   * opened at leads. Behind the brain's proxy the cookie is still Secure.
   */
  async verify(
    request: Request,
    opened: LinkPurpose,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, verifyPath(opened));
    if (network instanceof Response) return network;
    const insecure = this.refuseInsecure(request, transport);
    if (insecure) return insecure;
    const form = (await request.text().catch(() => "")).slice(0, 512);
    const key = sha256Hex(new URLSearchParams(form).get("t") ?? "");
    const link = await this.links.get(key);
    // Single use: whoever deletes it first has it.
    const taken = link ? await this.links.delete(key) : false;
    if (!link || !taken || link.expiresAt <= this.now()) return expired(opened);
    const cookie = await this.signIn(request, link);
    await this.runtime.signedIn?.("link");
    if (link.purpose === "sign-in") return see(landing(link), cookie);
    return back("ready", cookie);
  }

  /**
   * `POST /paperstage/signin/code` `code` or `/paperstage/draw/code`
   * `{code}`: the code from the mail, in the browser that asked for it. It
   * does what the link does, and either uses up both. Five wrong codes void
   * the link; an unknown and a wrong code get the same answer.
   */
  async useCode(
    request: Request,
    transport: WebRouteTransportContext | undefined,
    purpose: LinkPurpose,
  ): Promise<Response> {
    const path = purpose === "draw" ? DRAW_CODE_PATH : SIGN_IN_CODE_PATH;
    const network = visitorNetwork(request, transport, path);
    if (network instanceof Response) return network;
    const insecure = this.refuseInsecure(request, transport);
    if (insecure)
      return purpose === "draw" ? answer(403, { error: "insecure" }) : insecure;
    const wrong = (): Response =>
      purpose === "draw"
        ? answer(400, { error: "wrong-code" })
        : see(`${MINE_PATH}?sent=1&code=wrong`);
    const code = await codeIn(request, purpose);
    if ((await this.codeTries.count(network)) !== "allowed")
      return purpose === "draw"
        ? answer(429, { error: "rate-limited" })
        : see(`${MINE_PATH}?sent=1&code=rate-limited`);
    const waiting = cookieOf(request, PENDING);
    const pending = waiting ? await this.pending.get(sha256Hex(waiting)) : null;
    const link = pending ? await this.tryCode(pending.link, purpose) : null;
    if (!pending || !link) return wrong();
    if (!code || codeHash(pending.link, code) !== link.codeHash) {
      if (link.tries >= CODE_TRIES) await this.links.delete(pending.link);
      return wrong();
    }
    // Single use, as the link: whoever deletes it first has it.
    if (!(await this.links.delete(pending.link))) return wrong();
    await this.pending.delete(sha256Hex(waiting ?? ""));
    const cookie = await this.signIn(request, link);
    await this.runtime.signedIn?.("code");
    if (purpose === "sign-in") return see(landing(link), cookie);
    const ready = answer(200, { status: "ready" });
    ready.headers.set("Set-Cookie", cookie["Set-Cookie"]);
    return ready;
  }

  /**
   * The link a code is tried on, with the try counted before the code is
   * looked at, so codes sent at the same moment each use one; null when the
   * link is gone, not for this, or out of tries. A lost write means another
   * try was counted, so there are never more rounds than tries.
   */
  private async tryCode(
    key: string,
    purpose: LinkPurpose,
    rounds: number = CODE_TRIES + 1,
  ): Promise<Link | null> {
    const link = await this.links.get(key);
    if (
      link?.purpose !== purpose ||
      link.expiresAt <= this.now() ||
      link.tries >= CODE_TRIES ||
      rounds === 0
    )
      return null;
    const tried = { ...link, tries: link.tries + 1 };
    return (await this.links.compareAndSet(key, link, tried))
      ? tried
      : this.tryCode(key, purpose, rounds - 1);
  }

  /** A used link's session: this browser signed in as its address, and a drawing link's choice kept. */
  private async signIn(
    request: Request,
    link: Link,
  ): Promise<{ "Set-Cookie": string }> {
    const person = personKey(link.email);
    if (link.purpose === "draw")
      await this.remember(person, link.email, link.news);
    const drawer = randomBytes(24).toString("base64url");
    await this.drawers.set(sha256Hex(drawer), {
      person,
      email: link.email,
      expiresAt: this.now() + DRAWER_LIFE_S * 1000,
    });
    if (link.purpose === "draw") await this.syncOne(person);
    return {
      "Set-Cookie": setCookie(request, DRAWER, drawer, DRAWER_LIFE_S),
    };
  }

  /** `GET /paperstage/draw/access`: may this browser draw, and how many are left today. */
  async status(request: Request): Promise<Response> {
    const person = await this.personOf(request);
    const record = person ? await this.people.get(person) : null;
    if (!record) return answer(200, { verified: false });
    const drawn = record.day === this.today() ? record.drawn : 0;
    return answer(200, {
      verified: true,
      left: Math.max(0, DRAWS_PER_DAY - drawn),
    });
  }

  /** Who this browser is signed in as, while it lasts. */
  async personOf(request: Request): Promise<string | undefined> {
    return (await this.sessionOf(request))?.person;
  }

  /** The address this browser is signed in with: kept with the session, or with the drawing it chose about. */
  async emailOf(request: Request): Promise<string | undefined> {
    const session = await this.sessionOf(request);
    if (!session) return undefined;
    return session.email ?? (await this.people.get(session.person))?.email;
  }

  private async sessionOf(
    request: Request,
  ): Promise<z.output<typeof drawerSchema> | undefined> {
    const value = cookieOf(request, DRAWER);
    if (!value) return undefined;
    const drawer = await this.drawers.get(sha256Hex(value));
    return drawer && drawer.expiresAt > this.now() ? drawer : undefined;
  }

  /** Whose drawer this browser holds: signed in, by an address that chose about the news. */
  async drawerOf(request: Request): Promise<string | undefined> {
    const person = await this.personOf(request);
    return person && (await this.people.get(person)) ? person : undefined;
  }

  /** Count one draw against the address's day, if it has room. */
  async take(person: string, attempts = 8): Promise<"allowed" | "used-up"> {
    const current = await this.people.get(person);
    if (!current || attempts === 0) return "used-up";
    const today = this.today();
    const drawn = current.day === today ? current.drawn : 0;
    if (drawn >= DRAWS_PER_DAY) return "used-up";
    const next = {
      ...current,
      revision: current.revision + 1,
      day: today,
      drawn: drawn + 1,
    };
    return (await this.people.compareAndSet(person, current, next))
      ? "allowed"
      : this.take(person, attempts - 1);
  }

  /** Give back a draw counted at `at` that was not made: to that day only. */
  async refund(person: string, at: number): Promise<void> {
    await writeStored(this.people, person, (current) =>
      current.day === dayOf(at) && current.drawn > 0
        ? {
            ...current,
            revision: current.revision + 1,
            drawn: current.drawn - 1,
          }
        : undefined,
    );
  }

  /** The kept consent of an address: when, which notice, what they chose, where the list stands. */
  async consentOf(email: string): Promise<
    | {
        at: string;
        notice: string;
        choice: "news" | "no-news";
        list: ListState;
      }
    | undefined
  > {
    const record = await this.people.get(personKey(email));
    return record ? { ...record.consent, list: record.list } : undefined;
  }

  /** Make the list changes that waited for a newsletter; how many were made. */
  async syncList(): Promise<number> {
    const records = await this.people.list();
    const results = await Promise.all(
      records.map(({ key }) => this.syncOne(key)),
    );
    return results.filter(Boolean).length;
  }

  /** The address verified, with the choice made this time. */
  private async remember(
    person: string,
    email: string,
    news: boolean,
    attempts = 8,
  ): Promise<void> {
    if (attempts === 0) return;
    const current = await this.people.get(person);
    const consent = {
      at: new Date(this.now()).toISOString(),
      notice: CONSENT_NOTICE.version,
      choice: news ? ("news" as const) : ("no-news" as const),
    };
    const next: Person = {
      revision: (current?.revision ?? 0) + 1,
      email,
      verifiedAt: this.now(),
      consent,
      list: listAfterChoice(current?.list, news),
      day: current?.day ?? this.today(),
      drawn: current?.drawn ?? 0,
    };
    const written = current
      ? await this.people.compareAndSet(person, current, next)
      : await this.people.setIfNotExists(person, next);
    if (!written) await this.remember(person, email, news, attempts - 1);
  }

  /**
   * One address's waiting list change, made if the list is there. When the
   * person chose otherwise while it was on its way, the other change is made
   * after it.
   */
  private async syncOne(person: string): Promise<boolean> {
    const current = await this.people.get(person);
    if (!current) return false;
    const { email } = current;
    if (current.list === "remove-pending") {
      const result = await this.changeList({ action: "unsubscribe", email });
      if (result !== "done") return false;
      if (await this.stepList(person, "removed")) return true;
      return (await this.stepList(person, "removedAfterAll"))
        ? this.syncOne(person)
        : false;
    }
    if (!(await this.stepList(person, "send"))) return false;
    const result = await this.changeList({
      action: "subscribe",
      email,
      // Kept only once the link or its code was used.
      confirmed: true,
    });
    if (result === "unavailable") await this.stepList(person, "unsent");
    if (result !== "done") return false;
    if (await this.stepList(person, "added")) return true;
    return (await this.stepList(person, "addedAfterAll"))
      ? this.syncOne(person)
      : false;
  }

  private changeList(change: ListChange): Promise<ListChangeResult> {
    return this.runtime.changeList(change).catch(() => "failed" as const);
  }

  /** Take a step of an address's place on the list; false when it may not be taken. */
  private async stepList(
    person: string,
    step: Parameters<typeof listMachine.next>[1],
  ): Promise<boolean> {
    const { outcome } = await writeStored(this.people, person, (current) => {
      const list = listMachine.next(current.list, step);
      return list === undefined
        ? undefined
        : { ...current, revision: current.revision + 1, list };
    });
    return outcome === "written";
  }

  private today(): number {
    return dayOf(this.now());
  }
}

/** A moment's UTC day, as days since 1970. */
function dayOf(at: number): number {
  return Math.floor(at / DAY);
}

/**
 * Whether the visit is over HTTPS, so its cookies carry `Secure` and the
 * `__Host-` prefix that binds them to this host. Only a brain on this machine
 * (localhost and its subdomains) is visited over plain http, and there the
 * names stay unprefixed.
 */
function overHttps(request: Request): boolean {
  return !isThisMachine(new URL(request.url));
}

/** Whether an address is this machine's own: localhost or under it, or loopback. */
function isThisMachine({ origin, hostname }: URL): boolean {
  return isLoopbackIssuer(origin) || hostname.endsWith(".localhost");
}

function cookieName(request: Request, name: string): string {
  return overHttps(request) ? `__Host-${name}` : name;
}

/** The `Set-Cookie` that gives this browser `value` for `life` seconds; none to clear it. */
function setCookie(
  request: Request,
  name: string,
  value: string,
  life: number,
): string {
  const secure = overHttps(request) ? "; Secure" : "";
  return `${cookieName(request, name)}=${value}; Path=/; Max-Age=${life}; HttpOnly${secure}; SameSite=Lax`;
}

/** A cookie this browser sent, if any. */
function cookieOf(request: Request, name: string): string | undefined {
  const value = sentCookie(request, cookieName(request, name));
  return value === "" ? undefined : value;
}

function sentCookie(request: Request, sent: string): string | undefined {
  return (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sent}=`))
    ?.slice(sent.length + 1);
}

/**
 * A route that also clears the cookies from before the `__Host-` prefix,
 * where a browser still holds one: they sign nobody in any more.
 */
export function clearingOldCookies(
  route: WebRouteDefinition,
): WebRouteDefinition {
  return {
    ...route,
    handler: async (request, transport): Promise<Response> => {
      const response = await route.handler(request, transport);
      if (!overHttps(request)) return response;
      const held = [DRAWER, PENDING].filter(
        (name) => sentCookie(request, name) !== undefined,
      );
      if (held.length === 0) return response;
      const headers = new Headers(response.headers);
      held.forEach((name) =>
        headers.append(
          "Set-Cookie",
          `${name}=; Path=${PASTE_PAGE_PATH}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
        ),
      );
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    },
  };
}

/** A code as kept: hashed with its link's key, so it is never stored or compared plain. */
function codeHash(key: string, code: string): string {
  return sha256Hex(`${key}:${code}`);
}

/** Where a link for this leads, and where its button posts. */
function verifyPath(purpose: LinkPurpose): string {
  return purpose === "draw" ? VERIFY_PATH : SIGN_IN_VERIFY_PATH;
}

/** Where a link that does not work goes: back, saying so. */
function expired(opened: LinkPurpose): Response {
  return opened === "draw" ? back("expired") : see(`${MINE_PATH}?link=expired`);
}

/** Where a sign-in lands: the paperstage it names, in the editor, or My paperstages. */
function landing(link: Link): string {
  return link.edit ? `${EDITOR_PATH}?edit=${link.edit}` : MINE_PATH;
}

/** The six-digit code a request carries: a form's field, or the editor's JSON. */
async function codeIn(
  request: Request,
  purpose: LinkPurpose,
): Promise<string | undefined> {
  const text = (await request.text().catch(() => "")).slice(0, 512);
  const raw =
    purpose === "draw"
      ? z.object({ code: z.string() }).safeParse(
          ((): unknown => {
            try {
              return JSON.parse(text);
            } catch {
              // Not JSON: no code.
              return null;
            }
          })(),
        ).data?.code
      : new URLSearchParams(text).get("code");
  const code = raw?.replace(/\s/g, "");
  return code && CODE.test(code) ? code : undefined;
}

/** On to another page of the site, kept by no cache. */
function see(location: string, headers: Record<string, string> = {}): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: location, "Cache-Control": "no-store", ...headers },
  });
}

/** Back to the editor, saying how the link went. */
function back(
  drawing: "ready" | "expired",
  headers: Record<string, string> = {},
): Response {
  return see(`${EDITOR_PATH}?drawing=${drawing}`, headers);
}

/** What each link's mail says. */
const MAIL_WORDS: Readonly<
  Record<
    LinkPurpose,
    { title: string; open: string; button: string; fine: string }
  >
> = {
  draw: {
    title: "Your link to draw on Paperstage",
    open: "Open this link to draw pieces and scenery for your paperstage",
    button: "Start drawing",
    fine: "The link or the code works once, for half an hour. Afterwards that browser can draw five a day.",
  },
  "sign-in": {
    title: "Your link to sign in to Paperstage",
    open: "Open this link to edit your paperstages",
    button: "Sign in",
    fine: "The link or the code works once, for 15 minutes.",
  },
};

/** The link mail: what it says, plain and in the brain's mail frame. */
export function linkMail(
  link: string,
  brainName: string,
  purpose: LinkPurpose = "draw",
  code?: string,
): { title: string; body: string; html: string } {
  const words = MAIL_WORDS[purpose];
  const title = words.title;
  const body = [
    `${words.open}:`,
    "",
    link,
    "",
    ...(code ? [`Or enter this code where you asked: ${code}`, ""] : []),
    words.fine,
    "",
    "Didn't ask for this? Ignore it; nothing happens.",
  ].join("\n");
  const safe = escapeHtml(link);
  const html = renderMailFrame({
    title,
    rows: [
      mailHeaderRow({ eyebrow: brainName, heading: title }),
      `<tr><td style="padding:8px 32px 0;font-family:${MAIL_FONT};color:${MAIL_INK};font-size:15px;line-height:1.5;">
<p style="margin:0 0 16px;">${escapeHtml(words.open)}.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${MAIL_INK};border-radius:6px;"><a href="${safe}" style="display:inline-block;padding:10px 18px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(words.button)}</a></td></tr></table>${
        code
          ? `<p style="margin:20px 0 4px;font-size:13px;color:${MAIL_MUTED};">Or enter this code where you asked:</p>
<p style="margin:0;font-size:32px;font-weight:700;letter-spacing:6px;color:${MAIL_INK};">${escapeHtml(code)}</p>`
          : ""
      }
<p style="margin:16px 0 0;font-size:13px;color:${MAIL_MUTED};">${escapeHtml(words.fine)} Didn't ask for this? Ignore it; nothing happens.</p>
</td></tr>`,
    ],
    footer: escapeHtml(brainName),
  });
  return { title, body, html };
}

import { randomBytes } from "node:crypto";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { sha256Hex } from "@brains/utils/hash";
import {
  MAIL_FONT,
  MAIL_INK,
  MAIL_MUTED,
  mailHeaderRow,
  renderMailFrame,
} from "@brains/utils/mail-frame";
import { escapeHtml } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { EDITOR_PAGE_PATH, MINE_PATH, PASTE_PAGE_PATH } from "./state";
import { HourlyCount, answer, visitorNetwork, visitorUrl } from "./visitors";

/** Where a visitor asks for a link (POST), and asks whether they may draw (GET). */
export const ACCESS_PATH: string = `${PASTE_PAGE_PATH}/draw/access`;
/** Where the link in the mail leads. */
export const VERIFY_PATH: string = `${PASTE_PAGE_PATH}/draw/verify`;
/** Where the visitor lands after the link: the editor, saying how it went. */
const EDITOR_PATH = EDITOR_PAGE_PATH;
/** Where a visitor asks for a link to sign in with (a form's POST). */
export const SIGN_IN_PATH: string = `${PASTE_PAGE_PATH}/signin`;
/** Where a sign-in link leads. */
export const SIGN_IN_VERIFY_PATH: string = `${PASTE_PAGE_PATH}/signin/verify`;
/** Where a browser signs out (a form's POST). */
export const SIGN_OUT_PATH: string = `${PASTE_PAGE_PATH}/signout`;

/** How many pieces and strips one address may have drawn in a UTC day. */
export const DRAWS_PER_DAY = 5;
/** How many links one network, one address (no flooding an inbox) and the
 * brain as a whole may ask for or send in an hour. */
export const LINK_LIMITS: {
  readonly perAskerPerHour: number;
  readonly perAddressPerHour: number;
  readonly brainPerHour: number;
} = { perAskerPerHour: 5, perAddressPerHour: 3, brainPerHour: 60 };
/** What a link is for: drawing (with the newsletter's choice) or signing in to edit. */
export type LinkPurpose = "draw" | "sign-in";
const LINK_LIFE_MS: Readonly<Record<LinkPurpose, number>> = {
  draw: 30 * 60_000,
  "sign-in": 15 * 60_000,
};
const KEY = /^[a-f0-9]{64}$/;
const DRAWER_LIFE_S = 90 * 86_400;
const COOKIE = "ps_drawer";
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
});
/** A signed-in browser: whose address, the address itself (to claim with), and until when. */
const drawerSchema = z.object({
  person: z.string(),
  email: z.string().optional(),
  expiresAt: z.number(),
});
/** Where an address stands with the newsletter's list. */
export type ListState =
  "pending" | "added" | "declined" | "remove-pending" | "removed";
const listStateSchema: z.ZodType<ListState> = z.enum([
  "pending",
  "added",
  "declined",
  "remove-pending",
  "removed",
]);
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
}

/** What drawing by email takes: state, the brain's mail, and its newsletter. */
export interface AccessRuntime {
  readonly state: Pick<IRuntimeStateNamespace, "scoped">;
  /** Mail the visitor their link: sent, or not sendable from this brain. */
  sendLink(
    email: string,
    link: string,
    purpose: LinkPurpose,
  ): Promise<"sent" | "unavailable">;
  /** Change the newsletter's list: done, refused, or no list on this brain. */
  changeList(change: ListChange): Promise<"done" | "failed" | "unavailable">;
}

/** Who drew or signed in, by their address, as the brain keeps them: never logged. */
export const personKey = (email: string): string =>
  sha256Hex(email.trim().toLowerCase());

/**
 * Drawing behind an email, and signing in by email to edit. A visitor leaves
 * their address and gets a link; the link, once, sets an opaque cookie that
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
  private readonly links: IRuntimeStateStore<z.output<typeof linkSchema>>;
  private readonly drawers: IRuntimeStateStore<z.output<typeof drawerSchema>>;
  private readonly people: IRuntimeStateStore<Person>;
  private readonly networks: HourlyCount;
  private readonly addresses: HourlyCount;
  private readonly brain: HourlyCount;

  constructor(runtime: AccessRuntime, now: () => number = Date.now) {
    this.runtime = runtime;
    this.now = now;
    const { state } = runtime;
    this.links = state.scoped({
      namespace: "paperstage-draw-links",
      schema: linkSchema,
    });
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
      { perAskerPerHour: LINK_LIMITS.perAskerPerHour },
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
  }

  /** The one route of its own: `POST /paperstage/draw/access`. The paste
   * page's route hands on the GETs under `draw/`. */
  requestRoute(): WebRouteDefinition {
    return {
      path: ACCESS_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) =>
        this.requestLink(request, transport?.remoteAddress),
    };
  }

  /** Asking for a link to sign in, and signing out: both a plain form's POST. */
  signInRoutes(): WebRouteDefinition[] {
    return [
      {
        path: SIGN_IN_PATH,
        method: "POST",
        public: true,
        preview: true,
        handler: (request, transport) =>
          this.requestSignIn(request, transport?.remoteAddress),
      },
      {
        path: SIGN_OUT_PATH,
        method: "POST",
        public: true,
        preview: true,
        handler: (request, transport) =>
          this.signOut(request, transport?.remoteAddress),
      },
    ];
  }

  /** `POST /paperstage/draw/access` `{email, news}`: mail a link, if the limits allow. */
  async requestLink(
    request: Request,
    peer: string | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, peer, ACCESS_PATH);
    if (network instanceof Response) return network;
    const body: unknown = await request.json().catch(() => null);
    const asked = z
      .object({ email: z.email().max(254), news: z.boolean() })
      .safeParse(body);
    if (!asked.success) return answer(400, { error: "invalid-email" });
    const sent = await this.mailLink(request, peer, network, {
      email: asked.data.email.trim(),
      news: asked.data.news,
      purpose: "draw",
    });
    if (sent === "rate-limited") return answer(429, { error: "rate-limited" });
    if (sent === "unavailable") return answer(503, { error: "unavailable" });
    return answer(202, { status: "sent" });
  }

  /**
   * `POST /paperstage/signin` `email[, edit]`: mail a link to sign in, and
   * on to My paperstages, which says to check the inbox. It says so whether
   * or not the address keeps any paperstage.
   */
  async requestSignIn(
    request: Request,
    peer: string | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, peer, SIGN_IN_PATH);
    if (network instanceof Response) return network;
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
    const sent = await this.mailLink(request, peer, network, {
      email: email.data,
      news: false,
      purpose: "sign-in",
      ...(edit !== undefined && { edit }),
    });
    if (sent === "sent") return see(`${MINE_PATH}?sent=1`);
    return mine(`error=${sent}`);
  }

  /** `POST /paperstage/signout`: this browser is no one again. */
  async signOut(request: Request, peer: string | undefined): Promise<Response> {
    const network = visitorNetwork(request, peer, SIGN_OUT_PATH);
    if (network instanceof Response) return network;
    const value = cookieOf(request);
    if (value) await this.drawers.delete(sha256Hex(value));
    const secure =
      visitorUrl(request, peer).protocol === "https:" ? "; Secure" : "";
    return see(MINE_PATH, {
      "Set-Cookie": `${COOKIE}=; Path=${PASTE_PAGE_PATH}; Max-Age=0; HttpOnly${secure}; SameSite=Lax`,
    });
  }

  /** Mail a link, if the hour's limits allow: per network, per address and for the brain. */
  private async mailLink(
    request: Request,
    peer: string | undefined,
    network: string,
    link: {
      email: string;
      news: boolean;
      purpose: LinkPurpose;
      edit?: string;
    },
  ): Promise<"sent" | "rate-limited" | "unavailable"> {
    if (
      (await this.networks.count(network)) !== "allowed" ||
      (await this.addresses.count(personKey(link.email))) !== "allowed" ||
      (await this.brain.count("brain")) !== "allowed"
    )
      return "rate-limited";
    const token = randomBytes(24).toString("base64url");
    const key = sha256Hex(token);
    await this.links.set(key, {
      ...link,
      expiresAt: this.now() + LINK_LIFE_MS[link.purpose],
    });
    const origin = visitorUrl(request, peer).origin;
    const path = link.purpose === "draw" ? VERIFY_PATH : SIGN_IN_VERIFY_PATH;
    const sent = await this.runtime
      .sendLink(link.email, `${origin}${path}?t=${token}`, link.purpose)
      .catch(() => "unavailable" as const);
    if (sent === "sent") return "sent";
    await this.links.delete(key);
    return "unavailable";
  }

  /**
   * `GET /paperstage/draw/verify?t=…` or `/paperstage/signin/verify?t=…`:
   * the link, once. A link to draw goes back to the editor; one to sign in
   * to the paperstage it names, or My paperstages. A link that does not
   * work goes back where the path it was opened at leads. Behind the
   * brain's proxy the cookie is still Secure.
   */
  async verify(
    request: Request,
    opened: LinkPurpose = "draw",
    peer?: string,
  ): Promise<Response> {
    const url = visitorUrl(request, peer);
    const token = url.searchParams.get("t") ?? "";
    const key = sha256Hex(token);
    const link = token ? await this.links.get(key) : null;
    // Single use: whoever deletes it first has it.
    const taken = link ? await this.links.delete(key) : false;
    if (!link || !taken || link.expiresAt <= this.now())
      return opened === "draw"
        ? back("expired")
        : see(`${MINE_PATH}?link=expired`);
    const person = personKey(link.email);
    if (link.purpose === "draw")
      await this.remember(person, link.email, link.news);
    const drawer = randomBytes(24).toString("base64url");
    await this.drawers.set(sha256Hex(drawer), {
      person,
      email: link.email,
      expiresAt: this.now() + DRAWER_LIFE_S * 1000,
    });
    const secure = url.protocol === "https:" ? "; Secure" : "";
    const cookie = {
      "Set-Cookie": `${COOKIE}=${drawer}; Path=${PASTE_PAGE_PATH}; Max-Age=${DRAWER_LIFE_S}; HttpOnly${secure}; SameSite=Lax`,
    };
    if (link.purpose === "sign-in")
      return see(
        link.edit ? `${EDITOR_PATH}?edit=${link.edit}` : MINE_PATH,
        cookie,
      );
    await this.syncOne(person);
    return back("ready", cookie);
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
    const value = cookieOf(request);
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

  /** Give back a draw that was not made, on the day it was counted. */
  async refund(person: string, attempts = 8): Promise<void> {
    const current = await this.people.get(person);
    if (!current || attempts === 0) return;
    if (current.day !== this.today() || current.drawn === 0) return;
    const next = {
      ...current,
      revision: current.revision + 1,
      drawn: current.drawn - 1,
    };
    if (!(await this.people.compareAndSet(person, current, next)))
      await this.refund(person, attempts - 1);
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
    const listed = current?.list === "added";
    const list = news
      ? listed
        ? "added"
        : "pending"
      : listed || current?.list === "remove-pending"
        ? "remove-pending"
        : current?.list === "removed"
          ? "removed"
          : "declined";
    const next: Person = {
      revision: (current?.revision ?? 0) + 1,
      email,
      verifiedAt: this.now(),
      consent,
      list,
      day: current?.day ?? this.today(),
      drawn: current?.drawn ?? 0,
    };
    const written = current
      ? await this.people.compareAndSet(person, current, next)
      : await this.people.setIfNotExists(person, next);
    if (!written) await this.remember(person, email, news, attempts - 1);
  }

  /** One address's waiting list change, made if the list is there. */
  private async syncOne(person: string): Promise<boolean> {
    const current = await this.people.get(person);
    if (
      !current ||
      (current.list !== "pending" && current.list !== "remove-pending")
    )
      return false;
    const action = current.list === "pending" ? "subscribe" : "unsubscribe";
    const result = await this.runtime
      .changeList({ action, email: current.email })
      .catch(() => "failed" as const);
    if (result !== "done") return false;
    return this.people.compareAndSet(person, current, {
      ...current,
      revision: current.revision + 1,
      list: action === "subscribe" ? "added" : "removed",
    });
  }

  private today(): number {
    return Math.floor(this.now() / DAY);
  }
}

/** The session cookie this browser sent, if any. */
function cookieOf(request: Request): string | undefined {
  const value = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  return value === "" ? undefined : value;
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
  return new Response(null, {
    status: 303,
    headers: {
      Location: `${EDITOR_PATH}?drawing=${drawing}`,
      "Cache-Control": "no-store",
      ...headers,
    },
  });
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
    fine: "It works once, for half an hour, in the browser you open it in. Afterwards that browser can draw five a day.",
  },
  "sign-in": {
    title: "Your link to sign in to Paperstage",
    open: "Open this link to edit your paperstages",
    button: "Sign in",
    fine: "It works once, for 15 minutes, in the browser you open it in.",
  },
};

/** The link mail: what it says, plain and in the brain's mail frame. */
export function linkMail(
  link: string,
  brainName: string,
  purpose: LinkPurpose = "draw",
): { title: string; body: string; html: string } {
  const words = MAIL_WORDS[purpose];
  const title = words.title;
  const body = [
    `${words.open}:`,
    "",
    link,
    "",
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
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${MAIL_INK};border-radius:6px;"><a href="${safe}" style="display:inline-block;padding:10px 18px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(words.button)}</a></td></tr></table>
<p style="margin:16px 0 0;font-size:13px;color:${MAIL_MUTED};">${escapeHtml(words.fine)} Didn't ask for this? Ignore it; nothing happens.</p>
</td></tr>`,
    ],
    footer: escapeHtml(brainName),
  });
  return { title, body, html };
}

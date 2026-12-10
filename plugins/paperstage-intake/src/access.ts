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
import { PASTE_PAGE_PATH } from "./state";
import { HourlyCount, answer, visitorNetwork, visitorUrl } from "./visitors";

/** Where a visitor asks for a link (POST), and asks whether they may draw (GET). */
export const ACCESS_PATH: string = `${PASTE_PAGE_PATH}/draw/access`;
/** Where the link in the mail leads. */
export const VERIFY_PATH: string = `${PASTE_PAGE_PATH}/draw/verify`;
/** Where the visitor lands after the link: the editor, saying how it went. */
const EDITOR_PATH = `${PASTE_PAGE_PATH}/new`;

/** How many pieces and strips one address may have drawn in a UTC day. */
export const DRAWS_PER_DAY = 5;
/** How many links one network, one address (no flooding an inbox) and the
 * brain as a whole may ask for or send in an hour. */
export const LINK_LIMITS: {
  readonly perAskerPerHour: number;
  readonly perAddressPerHour: number;
  readonly brainPerHour: number;
} = { perAskerPerHour: 5, perAddressPerHour: 3, brainPerHour: 60 };
const LINK_LIFE_MS = 30 * 60_000;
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
});
const drawerSchema = z.object({ person: z.string(), expiresAt: z.number() });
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
  sendLink(email: string, link: string): Promise<"sent" | "unavailable">;
  /** Change the newsletter's list: done, refused, or no list on this brain. */
  changeList(change: ListChange): Promise<"done" | "failed" | "unavailable">;
}

/** Who drew, by their address, as the brain keeps them: never logged. */
const personKey = (email: string): string => sha256Hex(email.toLowerCase());

/**
 * Drawing behind an email. A visitor leaves their address and gets a link;
 * the link, once, sets an opaque cookie that lets this browser draw for 90
 * days, five pieces or strips a day per address. Unless they tick No news,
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
    const email = asked.data.email.trim();
    if (
      (await this.networks.count(network)) !== "allowed" ||
      (await this.addresses.count(personKey(email))) !== "allowed" ||
      (await this.brain.count("brain")) !== "allowed"
    )
      return answer(429, { error: "rate-limited" });
    const token = randomBytes(24).toString("base64url");
    const key = sha256Hex(token);
    await this.links.set(key, {
      email,
      news: asked.data.news,
      expiresAt: this.now() + LINK_LIFE_MS,
    });
    const origin = visitorUrl(request, peer).origin;
    const sent = await this.runtime
      .sendLink(email, `${origin}${VERIFY_PATH}?t=${token}`)
      .catch(() => "unavailable" as const);
    if (sent !== "sent") {
      await this.links.delete(key);
      return answer(503, { error: "unavailable" });
    }
    return answer(202, { status: "sent" });
  }

  /** `GET /paperstage/draw/verify?t=…`: the link, once; back to the editor. */
  async verify(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const token = url.searchParams.get("t") ?? "";
    const key = sha256Hex(token);
    const link = token ? await this.links.get(key) : null;
    // Single use: whoever deletes it first has it.
    const taken = link ? await this.links.delete(key) : false;
    if (!link || !taken || link.expiresAt <= this.now()) return back("expired");
    const person = personKey(link.email);
    await this.remember(person, link.email, link.news);
    const drawer = randomBytes(24).toString("base64url");
    await this.drawers.set(sha256Hex(drawer), {
      person,
      expiresAt: this.now() + DRAWER_LIFE_S * 1000,
    });
    await this.syncOne(person);
    const secure = url.protocol === "https:" ? "; Secure" : "";
    return back("ready", {
      "Set-Cookie": `${COOKIE}=${drawer}; Path=${PASTE_PAGE_PATH}; Max-Age=${DRAWER_LIFE_S}; HttpOnly${secure}; SameSite=Lax`,
    });
  }

  /** `GET /paperstage/draw/access`: may this browser draw, and how many are left today. */
  async status(request: Request): Promise<Response> {
    const person = await this.drawerOf(request);
    if (!person) return answer(200, { verified: false });
    const record = await this.people.get(person);
    const drawn = record?.day === this.today() ? record.drawn : 0;
    return answer(200, {
      verified: true,
      left: Math.max(0, DRAWS_PER_DAY - drawn),
    });
  }

  /** Whose drawer this browser holds, while it lasts. */
  async drawerOf(request: Request): Promise<string | undefined> {
    const cookie = request.headers.get("cookie") ?? "";
    const value = cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);
    if (!value) return undefined;
    const drawer = await this.drawers.get(sha256Hex(value));
    return drawer && drawer.expiresAt > this.now() ? drawer.person : undefined;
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

/** The link mail: what it says, plain and in the brain's mail frame. */
export function linkMail(
  link: string,
  brainName: string,
): { title: string; body: string; html: string } {
  const title = "Your link to draw on Paperstage";
  const body = [
    "Open this link to draw pieces and scenery for your paperstage:",
    "",
    link,
    "",
    "It works once, for half an hour, in the browser you open it in. Afterwards that browser can draw five a day.",
    "",
    "Didn't ask for this? Ignore it; nothing happens.",
  ].join("\n");
  const safe = escapeHtml(link);
  const html = renderMailFrame({
    title,
    rows: [
      mailHeaderRow({ eyebrow: brainName, heading: title }),
      `<tr><td style="padding:8px 32px 0;font-family:${MAIL_FONT};color:${MAIL_INK};font-size:15px;line-height:1.5;">
<p style="margin:0 0 16px;">Open the link to draw pieces and scenery for your paperstage.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${MAIL_INK};border-radius:6px;"><a href="${safe}" style="display:inline-block;padding:10px 18px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">Start drawing</a></td></tr></table>
<p style="margin:16px 0 0;font-size:13px;color:${MAIL_MUTED};">It works once, for half an hour, in the browser you open it in. Afterwards that browser can draw five a day. Didn't ask for this? Ignore it; nothing happens.</p>
</td></tr>`,
    ],
    footer: escapeHtml(brainName),
  });
  return { title, body, html };
}

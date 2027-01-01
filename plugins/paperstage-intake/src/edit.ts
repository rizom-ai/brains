import type { IRuntimeStateNamespace } from "@brains/sdk/internal/service-runtime";
import type {
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { headerlessDocument } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { headingTitle, pastedBody, pastedHeader } from "./paste";
import type { PastedPaperstage } from "./paste";
import { galleryMachine, galleryPlaceOf, keptForGood } from "./pasted-machine";
import { expired } from "./intake-reads";
import {
  EDIT_PATH,
  MADE_PATH,
  PASTE_MAX_LENGTH,
  SAVE_PATH,
  idOf,
} from "./state";
import {
  HourlyCount,
  answer,
  visitorNetwork,
  type VisitorLimits,
} from "./visitors";

export { EDIT_PATH, MADE_PATH, SAVE_PATH };
/** How many saves one network may make in an hour. */
export const SAVES_PER_HOUR = 120;
const SAVE_LIMITS: VisitorLimits = {
  perAskerPerHour: SAVES_PER_HOUR,
  togetherPerHour: 600,
};

/** What editing takes: the pasted paperstages and the claims on them, through the entity service. */
export interface EditRuntime {
  /** A pasted paperstage, by its id; null when there is none. */
  read(id: string): Promise<PastedPaperstage | null>;
  /** Write a paperstage over the one stored, if that is still the one read; false when it changed. */
  write(next: PastedPaperstage, expectedContentHash: string): Promise<boolean>;
  /** Its claim open again in the Inbox: a paperstage an edit takes out of the gallery, to look at again; false when it could not be opened. */
  reviewAgain(id: string, at: string): Promise<boolean>;
  /** Its open to-do told that what it asks to show changed, if it asks. */
  askEdited(id: string, at: string): Promise<void>;
  /** The ids of the paperstages an address owns, by its person key. */
  ownedBy(person: string): Promise<string[]>;
  /** Who owns a paperstage, by their addresses' person keys: who claimed it from the browser that made it. */
  ownersOf(id: string): Promise<string[]>;
  /** Claim a paperstage for an address, as the claim form does, without alerting the owner: it no longer expires. */
  keep(id: string, email: string, receivedAt: string): Promise<void>;
  readonly state: Pick<IRuntimeStateNamespace, "scoped">;
}

/** Who a browser is signed in as: their address's person key, and the address. */
export interface Sessions {
  personOf(request: Request): Promise<string | undefined>;
  emailOf(request: Request): Promise<string | undefined>;
}

/** The browser's proof: the form token it made the paperstage with, kept in that browser. */
const secretSchema = z.string().regex(/^[a-f0-9]{64}$/);
const loadSchema = z.object({
  key: z.string(),
  secret: secretSchema.optional(),
});
/** The form tokens a browser made paperstages with, as it kept them. */
const madeSchema = z.object({ secrets: z.array(secretSchema).max(100) });
const saveSchema = loadSchema.extend({
  version: z.string().max(128),
  markdown: z
    .string()
    .max(PASTE_MAX_LENGTH)
    .refine((text) => text.trim() !== ""),
});

/**
 * What a save must start from: the words, the title and the look. Not the
 * rest of the record, so a claim or an approval meanwhile is no conflict.
 */
export function versionOf(paperstage: PastedPaperstage): string {
  const { title, stage, paper } = paperstage.metadata;
  return sha256Hex(
    JSON.stringify([paperstage.content, title, stage ?? null, paper ?? null]),
  ).slice(0, 32);
}

/**
 * A paperstage as the editor holds it: a header with what its body does not
 * say, then the body. A save reads the outline as a document, so a body with
 * nothing to state over it goes under a header that states nothing, and no
 * block it opens with is read back as the header.
 */
export function outlineOf(paperstage: PastedPaperstage): string {
  const { title, stage, paper } = paperstage.metadata;
  const body = paperstage.content.trim();
  const header = [
    ...(title !== headingTitle(body) ? [`title: ${title}`] : []),
    ...(stage ? [`stage: ${stage}`] : []),
    ...(paper ? [`paper: ${paper}`] : []),
  ];
  return header.length > 0
    ? `---\n${header.join("\n")}\n---\n\n${body}\n`
    : headerlessDocument(`${body}\n`);
}

/** Whether an edit takes a paperstage back: out of the gallery, or from
 * anyone's sight where its owner made it public by hand. */
function takenBack(paperstage: PastedPaperstage): boolean {
  return (
    galleryMachine.can(galleryPlaceOf(paperstage), "takeOut") ||
    paperstage.visibility === "public"
  );
}

/** The paperstage with an edited outline: its words, title and look; the rest kept. */
function edited(
  paperstage: PastedPaperstage,
  markdown: string,
): PastedPaperstage {
  const { stage: _stage, paper: _paper, ...kept } = paperstage.metadata;
  return {
    ...paperstage,
    content: pastedBody(markdown),
    metadata: { ...kept, ...pastedHeader(markdown) },
  };
}

/**
 * Out of the gallery, as before it was asked for: restricted, a draft, at
 * its link only. It was kept while it was shown, and stays kept.
 */
function withdrawn(paperstage: PastedPaperstage): PastedPaperstage {
  const { publishedAt: _published, ...kept } = keptForGood(paperstage).metadata;
  return {
    ...paperstage,
    visibility: "restricted",
    metadata: { ...kept, slug: "pasted", status: "draft" },
  };
}

/**
 * Editing a made paperstage, over the same link. The browser that made it
 * proves it with the form token it made it with; anyone else signs in with
 * an email that browser claimed it with. A save carries the version it started from
 * and is refused when the paperstage changed since.
 */
export class PaperstageEditing {
  private readonly runtime: EditRuntime;
  private readonly sessions: Sessions;
  private readonly now: () => number;
  private readonly saves: HourlyCount;

  constructor(
    runtime: EditRuntime,
    sessions: Sessions,
    now: () => number = Date.now,
  ) {
    this.runtime = runtime;
    this.sessions = sessions;
    this.now = now;
    this.saves = new HourlyCount(
      runtime.state,
      "paperstage-edit-saves",
      SAVE_LIMITS,
      now,
    );
  }

  /** Its routes: loading an outline to edit, saving it, and keeping what a browser made. */
  routes(): WebRouteDefinition[] {
    return [
      {
        path: EDIT_PATH,
        method: "POST",
        public: true,
        preview: true,
        handler: (request, transport) => this.load(request, transport),
      },
      {
        path: SAVE_PATH,
        method: "POST",
        public: true,
        preview: true,
        handler: (request, transport) => this.save(request, transport),
      },
      {
        path: MADE_PATH,
        method: "POST",
        public: true,
        preview: true,
        handler: (request, transport) => this.keepMade(request, transport),
      },
    ];
  }

  /** `POST /paperstage/edit` `{key, secret?}`: the outline and its version, to whoever may edit it. */
  async load(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, EDIT_PATH);
    if (network instanceof Response) return network;
    const asked = loadSchema.safeParse(await request.json().catch(() => null));
    if (!asked.success) return answer(400, { error: "invalid" });
    const found = await this.editable(request, asked.data);
    if (found instanceof Response) return found;
    return answer(200, {
      markdown: outlineOf(found),
      version: versionOf(found),
    });
  }

  /** `POST /paperstage/save` `{key, secret?, version, markdown}`: the outline over the same link. */
  async save(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, SAVE_PATH);
    if (network instanceof Response) return network;
    const asked = saveSchema.safeParse(await request.json().catch(() => null));
    if (!asked.success) return answer(400, { error: "invalid" });
    if ((await this.saves.count(network)) !== "allowed")
      return answer(429, { error: "rate-limited" });
    const found = await this.editable(request, asked.data);
    if (found instanceof Response) return found;
    if (versionOf(found) !== asked.data.version)
      return answer(409, { error: "changed" });
    const changed = edited(found, asked.data.markdown);
    const saved = { saved: 1, version: versionOf(changed) };
    if (versionOf(changed) === versionOf(found)) return answer(200, saved);
    // A changed paperstage in the gallery leaves it, and is shown again once
    // the owner has looked at it again. Their to-do is opened first: stopped
    // in between, it is still shown as it was, and saving again goes on.
    const review = takenBack(found);
    const at = new Date(this.now()).toISOString();
    if (review && !(await this.runtime.reviewAgain(found.id, at)))
      return answer(503, { error: "unavailable" });
    const next = review ? withdrawn(changed) : changed;
    if (!(await this.runtime.write(next, found.contentHash)))
      return answer(409, { error: "changed" });
    // One that still waits for the owner says that it changed. The edit is
    // saved either way: an approval names the version it is for.
    if (!review)
      await this.runtime.askEdited(found.id, at).catch(() => undefined);
    return answer(200, { ...saved, ...(review && { review: true }) });
  }

  /**
   * `POST /paperstage/mine/made` `{secrets}`: a signed-in browser claims the
   * paperstages it made for its email, each proved by the form's token it
   * made it with, unless another address claimed it first. What it may stop
   * sending comes back as settled: kept, another's, or expired. One the brain
   * does not know may still be on its way, so it stays to be asked again.
   */
  async keepMade(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, MADE_PATH);
    if (network instanceof Response) return network;
    const asked = madeSchema.safeParse(await request.json().catch(() => null));
    if (!asked.success) return answer(400, { error: "invalid" });
    const person = await this.sessions.personOf(request);
    const email = person ? await this.sessions.emailOf(request) : undefined;
    if (!person || !email) return answer(401, { error: "sign-in" });
    const outcomes = await Promise.all(
      [...new Set(asked.data.secrets)].map(async (secret) => {
        const key = sha256Hex(secret);
        const id = idOf(key);
        const paperstage = id ? await this.runtime.read(id) : null;
        if (!id || !paperstage) return { key, kept: false, settled: false };
        if (expired(paperstage, this.now()))
          return { key, kept: false, settled: true };
        const owners = await this.runtime.ownersOf(id);
        if (owners.length > 0) return { key, kept: false, settled: true };
        await this.runtime.keep(id, email, new Date(this.now()).toISOString());
        return { key, kept: true, settled: true };
      }),
    );
    return answer(200, {
      kept: outcomes.filter((outcome) => outcome.kept).length,
      settled: outcomes
        .filter((outcome) => outcome.settled)
        .map((outcome) => outcome.key),
    });
  }

  /** Whether this browser is signed in with an email that owns a paperstage. */
  async owns(request: Request, id: string): Promise<boolean> {
    const person = await this.sessions.personOf(request);
    return person ? (await this.runtime.ownersOf(id)).includes(person) : false;
  }

  /** Whether this browser is signed in. */
  async signedIn(request: Request): Promise<boolean> {
    return (await this.sessions.personOf(request)) !== undefined;
  }

  /** The paperstages the signed-in email owns; undefined when no one is signed in. */
  async mine(
    request: Request,
  ): Promise<{ key: string; title: string }[] | undefined> {
    const person = await this.sessions.personOf(request);
    if (!person) return undefined;
    const ids = await this.runtime.ownedBy(person);
    const found = await Promise.all(
      ids.map(async (id) => {
        const paperstage = await this.runtime.read(id);
        return paperstage && !expired(paperstage, this.now())
          ? [{ key: id.slice(-64), title: paperstage.metadata.title }]
          : [];
      }),
    );
    return found.flat();
  }

  /** The paperstage a key names, if this browser may edit it; else the answer that says why not. */
  private async editable(
    request: Request,
    asked: z.output<typeof loadSchema>,
  ): Promise<PastedPaperstage | Response> {
    const id = idOf(asked.key);
    const paperstage = id ? await this.runtime.read(id) : null;
    if (!paperstage || !id) return answer(404, { error: "not-found" });
    if (expired(paperstage, this.now()))
      return answer(410, { error: "expired" });
    const made =
      asked.secret !== undefined && sha256Hex(asked.secret) === asked.key;
    if (!made && !(await this.owns(request, id)))
      return answer(401, { error: "sign-in" });
    return paperstage;
  }
}

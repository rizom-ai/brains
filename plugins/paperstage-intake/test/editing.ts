import { type FormHttpHandlers } from "@brains/forms";
import { z } from "@brains/utils/zod";
import { pastePageRoute } from "../src";
import { personKey } from "../src/access";
import {
  EDIT_PATH,
  MADE_PATH,
  PaperstageEditing,
  SAVE_PATH,
} from "../src/edit";
import { editRuntime } from "../src/intake-claims";
import {
  brain,
  formToken,
  handlers,
  origin,
  peer,
  submit,
  type Harness,
} from "./brain";

export const OUTLINE = `---
title: Pasted with a title
stage: night
paper: kraft
---

# How a brain works

## Files

Plain text.
`;

export const MAKER = "maker@example.com";
/** A browser signed in as the maker, as the session cookie names them. */
export const SIGNED_IN = "ps_drawer=maker";
export const OTHER = "ps_drawer=other";

export interface Setup {
  harness: Harness;
  now: { value: number };
  editing: PaperstageEditing;
  paste: FormHttpHandlers;
  claim: FormHttpHandlers;
}

export async function setup(): Promise<Setup> {
  const { harness, now } = await brain();
  const entities = harness.getEntityService();
  const sessions = {
    personOf: async (request: Request): Promise<string | undefined> => {
      const cookie = request.headers.get("cookie");
      if (cookie === SIGNED_IN) return personKey(MAKER);
      if (cookie === OTHER) return personKey("other@example.com");
      return undefined;
    },
    emailOf: async (request: Request): Promise<string | undefined> => {
      const cookie = request.headers.get("cookie");
      if (cookie === SIGNED_IN) return MAKER;
      if (cookie === OTHER) return "other@example.com";
      return undefined;
    },
  };
  const editing = new PaperstageEditing(
    editRuntime({
      entityReads: entities,
      entityWrites: entities,
      classRuntimeState: harness.getMockShell().getRuntimeState(),
    }),
    sessions,
    () => now.value,
  );
  return {
    harness,
    now,
    editing,
    paste: handlers(harness, now, "paste").http,
    claim: handlers(harness, now, "claim").http,
  };
}

/** Make a paperstage as a browser does: the key in its link, and the form's token it kept. */
export async function make(
  s: Setup,
  markdown: string = OUTLINE,
): Promise<{ key: string; secret: string }> {
  const secret = await formToken(s.paste, "/write");
  const made = await s.paste.handle(
    new Request(`${origin}/write`, {
      method: "POST",
      body: new URLSearchParams({
        token: secret,
        markdown,
        website: "",
      }).toString(),
      headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    }),
    { remoteAddress: peer },
  );
  const key = /\/paperstage\/([a-f0-9]{64})/.exec(
    made.headers.get("location") ?? "",
  )?.[1];
  if (!key) throw new Error("No key");
  return { key, secret };
}

/** Claim a paperstage by the form: with the token it was made with, as its maker's browser does, or by its link alone. */
export async function claimIt(
  s: Setup,
  made: { key: string; secret?: string },
  email: string = MAKER,
  gallery = false,
): Promise<Response> {
  return submit(s.claim, "/paperstage/claim", {
    link: `${origin}/paperstage/${made.key}`,
    email,
    ...(made.secret !== undefined && { made: made.secret }),
    ...(gallery && { gallery: "show" }),
  });
}

export const post = (
  path: string,
  body: unknown,
  { cookie, from = origin }: { cookie?: string; from?: string } = {},
): Request =>
  new Request(`${origin}${path}`, {
    method: "POST",
    headers: {
      origin: from,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });

export const loaded: z.ZodObject<{
  markdown: z.ZodString;
  version: z.ZodString;
}> = z.object({ markdown: z.string(), version: z.string() });

export async function load(
  s: Setup,
  body: unknown,
  options: { cookie?: string } = {},
): Promise<Response> {
  return s.editing.load(post(EDIT_PATH, body, options), {
    remoteAddress: peer,
  });
}

export async function keepMade(
  s: Setup,
  secrets: string[],
  cookie?: string,
): Promise<Response> {
  return s.editing.keepMade(
    post(MADE_PATH, { secrets }, cookie ? { cookie } : {}),
    { remoteAddress: peer },
  );
}

export async function claims(
  s: Setup,
): Promise<{ content: string; metadata: Record<string, unknown> }[]> {
  return s.harness.getEntityService().listEntities({
    entityType: "paperstage-claim",
    options: { filter: { visibilityScope: "restricted" } },
  });
}

export function storedPaste(
  s: Setup,
  key: string,
): ReturnType<ReturnType<Harness["getEntityService"]>["getEntity"]> {
  return s.harness.getEntityService().getEntity({
    entityType: "paperstage",
    id: `paperstage-paste-${key}`,
    visibilityScope: "restricted",
  });
}

export async function save(
  s: Setup,
  body: unknown,
  options: { cookie?: string; from?: string; peer?: string } = {},
): Promise<Response> {
  return s.editing.save(post(SAVE_PATH, body, options), {
    remoteAddress: options.peer ?? peer,
  });
}

export function pageRoute(s: Setup): ReturnType<typeof pastePageRoute> {
  return pastePageRoute(
    {
      entityReads: s.harness.getEntityService(),
      themeCSS: "",
      siteUrl: origin,
      localSiteUrl: undefined,
      preferLocalUrls: false,
    },
    { editing: s.editing },
  );
}

export async function open(
  s: Setup,
  path: string,
  cookie?: string,
): Promise<Response> {
  return pageRoute(s).handler(
    new Request(`${origin}${path}`, cookie ? { headers: { cookie } } : {}),
  );
}

import { afterEach, beforeEach, expect, it } from "bun:test";
import { EditorView } from "@codemirror/view";
import { z } from "@brains/utils/zod";
import { act } from "react";
import {
  fakeEntry,
  fakeStudio,
  fakeType,
} from "../../test/fixtures/fake-studio";
import {
  mountStudio,
  waitForStudio,
  type MountedStudio,
} from "../../test/fixtures/mounted-studio";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi, type EntityDetail } from "./api";

/** Two people on one entry, through the mounted app: a save refused because
 * someone else saved first, and what is written while that is settled. */

const savePayload = z.object({
  frontmatter: z.record(z.string(), z.unknown()),
  body: z.string(),
  baseContentHash: z.string(),
  keepHere: z.literal(true).optional(),
});
const settlePayload = z.object({
  conflictId: z.string(),
  action: z.enum(["apply", "keep-current"]),
});
type Texts = Pick<EntityDetail, "frontmatter" | "body">;

const { watch, held, settle } = watchRequests();
let studio: MountedStudio;
let entries: EntityDetail[];
/** The refused saves the brain keeps for the Inbox. */
let inbox: Map<string, Texts>;
/** Keeps the brain from answering a save until the test lets it. */
let gate: Promise<undefined> | undefined;
let offline: boolean;
/** The draft holds another brain's words: saving it takes the entry off the site. */
let leavesSite: boolean;

const entry = (): EntityDetail => {
  const [first] = entries;
  if (!first) throw new Error("No entry");
  return first;
};
function store(texts: Partial<Texts>): void {
  const now = entry();
  const version = Number(now.contentHash.split("-").at(-1)) + 1;
  entries = [{ ...now, ...texts, contentHash: `harbor-${version}` }];
}

/** A save over the version it names is stored; over another it is refused and
 * kept as a conflict, which can be applied or dropped. */
async function save(request: unknown): Promise<Response> {
  const { baseContentHash, keepHere, ...texts } = savePayload.parse(request);
  if (gate) await held(gate);
  if (offline) return Response.json({ error: "Unavailable" }, { status: 503 });
  if (baseContentHash === entry().contentHash) {
    if (leavesSite && !keepHere)
      return Response.json(
        {
          error: "The site leaves it out. Save anyway?",
          code: "kept-here",
          acknowledgement: "kept-here",
        },
        { status: 412 },
      );
    const skipped = texts.body === entry().body;
    if (!skipped) store(texts);
    return Response.json({ entityId: "harbor", jobId: "1", skipped });
  }
  const conflictId = `conflict-${inbox.size + 1}`;
  inbox.set(conflictId, texts);
  return Response.json(
    { error: "This entry changed since you opened it.", conflictId },
    { status: 409 },
  );
}
function settleConflict(request: unknown): Response {
  const { conflictId, action } = settlePayload.parse(request);
  const texts = inbox.get(conflictId);
  if (!texts)
    return Response.json(
      { error: "The conflict no longer exists" },
      { status: 409 },
    );
  if (action === "apply") store(texts);
  inbox.delete(conflictId);
  return Response.json({ resolved: true });
}

function writing(): EditorView {
  const host = document.querySelector<HTMLElement>(".cm-editor");
  const view = host && EditorView.findFromDOM(host);
  if (!view) throw new Error("No writing");
  return view;
}
const text = (): string => writing().state.doc.toString();
const title = (): string | undefined =>
  document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Title"]')
    ?.value;
const bar = (): string =>
  document.querySelector("[data-studio-save-state]")?.textContent ?? "";
const offered = (): boolean =>
  document.querySelector("[data-studio-draft-offer]") !== null;

async function write(more: string): Promise<void> {
  await act(async () => {
    const view = writing();
    view.dispatch({ changes: { from: view.state.doc.length, insert: more } });
  });
}
/** The last match: a question is asked over the comparison. */
async function press(label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")]
    .filter(({ textContent }) => textContent === label)
    .at(-1);
  if (!button) throw new Error(`Missing button: ${label}`);
  await act(async () => button.click());
  await settle();
}

/** A colleague saves; then a save of one's own is refused. */
async function refusedSave(): Promise<void> {
  await write(" My first line.");
  store({ body: "The colleague's text." });
  await press("Save changes");
  await waitForStudio(() => bar().startsWith("Conflict"));
}

beforeEach(async () => {
  gate = undefined;
  offline = false;
  leavesSite = false;
  inbox = new Map();
  entries = [fakeEntry("note", "harbor", { title: "harbor" }, "Boats leave.")];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch((input, init) =>
      fakeStudio({
        types: [fakeType("note", "Note")],
        entries,
        fields: [{ name: "title", label: "Title", widget: "string" }],
        answer: (url, request) => {
          const body = (): unknown => JSON.parse(String(request?.body));
          if (url.pathname.endsWith("/api/conflicts"))
            return Promise.resolve(settleConflict(body()));
          if (request?.method === "PUT") return save(body());
          return undefined;
        },
      })(input, init),
    ),
  });
  studio = await mountStudio(
    api,
    "/studio/entities/note/harbor",
    "/studio",
    "mara",
  );
  await waitForStudio(() => document.querySelector(".cm-editor") !== null);
  await settle();
});

afterEach(async () => studio.close());

it("keeps mine as it is on screen, with what was written since the refused save", async () => {
  await refusedSave();
  await write(" A whole paragraph written after it.");
  await studio.input("Title", "harbor at night");

  await press("Keep mine");
  await press("Save over latest");
  await waitForStudio(() => bar().startsWith("Saved"));

  const mine =
    "Boats leave. My first line. A whole paragraph written after it.";
  expect(text()).toBe(mine);
  expect(title()).toBe("harbor at night");
  expect(entry().body).toBe(mine);
  expect(entry().frontmatter).toEqual({ title: "harbor at night" });
  // The brain has the newer text now; what it kept of the older one is gone.
  expect(inbox.size).toBe(0);

  await write(" Not saved yet.");
  const footer = document.querySelector("[data-studio-save-bar]")?.textContent;
  expect(footer).toContain("Unsaved changes");
  expect(footer).not.toContain("Saved.");
});

it("saves the version shown beside the latest when it is chosen in the comparison", async () => {
  await refusedSave();
  await write(" Written later.");
  await press("Compare changes");
  const shown = document.querySelector("textarea[readonly]");
  expect(shown?.textContent).toContain("Written later.");
  await press("Save my version");
  await press("Save over latest");
  await waitForStudio(() => bar().startsWith("Saved"));
  expect(text()).toBe("Boats leave. My first line. Written later.");
  expect(entry().body).toBe(text());
});

it("does not call words saved that were written while mine was being saved", async () => {
  await refusedSave();
  const answer = Promise.withResolvers<undefined>();
  gate = answer.promise;
  await press("Keep mine");
  await press("Save over latest");
  expect(bar()).toBe("Saving…");
  await write(" Written meanwhile.");
  gate = undefined;
  await act(async () => answer.resolve(undefined));
  await settle();

  expect(entry().body).toBe("Boats leave. My first line.");
  expect(text()).toBe("Boats leave. My first line. Written meanwhile.");
  expect(bar()).toBe("Unsaved changes");
  await press("Save changes");
  expect(entry().body).toBe(text());
});

it("does not overwrite a version saved after the comparison", async () => {
  await refusedSave();
  await press("Keep mine");
  store({ body: "The colleague's second text." });
  await press("Save over latest");
  expect(bar()).toStartWith("Conflict");
  expect(entry().body).toBe("The colleague's second text.");
  expect(text()).toBe("Boats leave. My first line.");

  await write(" And more.");
  await press("Keep mine");
  await press("Save over latest");
  expect(bar()).toStartWith("Saved");
  expect(entry().body).toBe("Boats leave. My first line. And more.");
  // Every older text of the draft is gone from the Inbox, not only the last.
  expect(inbox.size).toBe(0);
});

it("keeps the draft and asks again when mine could not be saved", async () => {
  await refusedSave();
  await write(" Written later.");
  offline = true;
  await press("Keep mine");
  await press("Save over latest");
  const mine = "Boats leave. My first line. Written later.";
  expect(bar()).toBe("Save not confirmed");
  expect(text()).toBe(mine);
  expect(inbox.size).toBe(1);

  offline = false;
  await press("Save changes");
  expect(entry().body).toBe("The colleague's text.");
  await press("Save my version");
  expect(bar()).toStartWith("Saved");
  expect(entry().body).toBe(mine);
  expect(inbox.size).toBe(0);
});

it("does not call the entry saved already once more is written", async () => {
  const footer = (): string =>
    document.querySelector("[data-studio-save-bar]")?.textContent ?? "";
  await press("Save changes");
  expect(footer()).toContain("already saved");

  await write(" One more line.");
  expect(footer()).toContain("Unsaved changes");
  expect(footer()).not.toContain("already saved");
});

it("asks first when mine takes a public entry off the site", async () => {
  await refusedSave();
  await write(" Written later.");
  leavesSite = true;
  await press("Keep mine");
  await press("Save over latest");
  expect(document.body.textContent).toContain("The site leaves it out.");
  expect(entry().body).toBe("The colleague's text.");
  expect(inbox.size).toBe(1);
  // The question is asked over the page, whose Save has the same name.
  await press("Save changes");
  expect(bar()).toStartWith("Saved");
  expect(entry().body).toBe("Boats leave. My first line. Written later.");
  expect(inbox.size).toBe(0);
});

it("keeps a copy to restore when the latest takes the draft's place", async () => {
  await refusedSave();
  await write(" A whole paragraph written after it.");
  await studio.input("Title", "harbor at night");
  await press("Replace my draft with latest…");
  await press("Replace with latest");

  expect(text()).toBe("The colleague's text.");
  expect(title()).toBe("harbor");
  expect(bar()).toStartWith("Saved");
  expect(entry().body).toBe("The colleague's text.");
  expect(inbox.size).toBe(0);
  expect(offered()).toBe(true);

  await press("Restore");
  const mine =
    "Boats leave. My first line. A whole paragraph written after it.";
  expect(text()).toBe(mine);
  expect(title()).toBe("harbor at night");
  expect(offered()).toBe(false);
  // It is older than what is stored: nothing is saved over that unasked.
  expect(bar()).toStartWith("Conflict");
  await press("Keep mine");
  await press("Save over latest");
  expect(bar()).toStartWith("Saved");
  expect(entry().body).toBe(mine);
  expect(entry().frontmatter).toEqual({ title: "harbor at night" });
});

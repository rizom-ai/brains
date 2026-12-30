import { afterEach, beforeEach, expect, it } from "bun:test";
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
import { StudioApi } from "./api";

/** "Write one for me", through the mounted app on a fake transport. */

const { watch, held, settle } = watchRequests();
let studio: MountedStudio;
/** The questions the brain has not answered yet, by the field asked about. */
let answers: Map<string, (response: Response) => void>;
let saved: number;

const summary = (text: string): Response =>
  Response.json({
    variant: "summarize",
    targetField: "summary",
    suggestion: text,
  });

const field = (name: string): HTMLElement => {
  const found = [
    ...document.querySelectorAll<HTMLElement>("[data-studio-field-assist]"),
  ].find((candidate) => candidate.textContent.startsWith(name));
  if (!found) throw new Error(`No field ${name}`);
  return found;
};
const button = (name: string, label: string): HTMLButtonElement | undefined =>
  [...field(name).querySelectorAll("button")].find(
    (candidate) => candidate.textContent === label,
  );
async function press(name: string, label: string): Promise<void> {
  const found = button(name, label);
  if (!found) throw new Error(`No ${label} at ${name}`);
  await act(async () => found.click());
}
async function answer(name: string, response: Response): Promise<void> {
  await act(async () => answers.get(name)?.(response));
  await settle();
}
async function open(id: string): Promise<void> {
  await act(async () => studio.history.push(`/studio/entities/note/${id}`));
  await waitForStudio(() => document.body.textContent.includes(id));
  await settle();
}

beforeEach(async () => {
  answers = new Map();
  saved = 0;
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(
      fakeStudio({
        types: [fakeType("note", "Note")],
        entries: [
          fakeEntry("note", "harbor", { title: "harbor", status: "draft" }),
          fakeEntry("note", "island", { title: "island", status: "draft" }),
        ],
        fields: [
          { name: "title", label: "Title", widget: "string" },
          {
            name: "summary",
            label: "Summary",
            widget: "text",
            required: false,
          },
          {
            name: "tags",
            label: "Tags",
            widget: "list",
            required: false,
            field: { name: "tags", label: "Tags", widget: "string" },
          },
        ],
        answer: (url, init) => {
          if (url.pathname.endsWith("/assist")) {
            const { targetField } = JSON.parse(String(init?.body));
            return held(
              new Promise<Response>((resolve) => {
                answers.set(targetField, resolve);
              }),
            );
          }
          if (init?.method === "PUT") {
            saved += 1;
            return Promise.resolve(
              Response.json({ entityId: "harbor", jobId: "1", skipped: false }),
            );
          }
          return undefined;
        },
      }),
    ),
  });
  studio = await mountStudio(api, "/studio/entities/note/harbor");
  await waitForStudio(() => document.body.textContent.includes("Summary"));
  await settle();
});
afterEach(async () => {
  await studio.close();
});

it("never shows one entry's suggestion on another", async () => {
  await press("Summary", "Write one for me");
  await open("island");
  await answer("summary", summary("Boats leave at noon."));
  expect(document.body.textContent).not.toContain("Boats leave at noon.");
  expect(button("Summary", "Write one for me")?.disabled).toBe(false);
});

it("puts a suggestion in its field once it is applied", async () => {
  await press("Summary", "Write one for me");
  await answer("summary", summary("Boats leave at noon."));
  await press("Summary", "Apply");
  expect(field("Summary").querySelector("textarea")?.value).toBe(
    "Boats leave at noon.",
  );
  expect(button("Summary", "Write one for me")?.disabled).toBe(false);
});

it("keeps a suggestion while the entry saves", async () => {
  await press("Summary", "Write one for me");
  await answer("summary", summary("Boats leave at noon."));
  await studio.input("Title", "harbor at night");
  await studio.click("Save changes");
  await waitForStudio(() => saved === 1);
  await settle();
  expect(field("Summary").textContent).toContain("Boats leave at noon.");
});

it("asks for two fields at once, each with its own answer", async () => {
  await press("Summary", "Write one for me");
  await press("Tags", "Suggest tags");
  await answer("summary", summary("Boats leave at noon."));
  await answer(
    "tags",
    Response.json({
      variant: "tag-suggest",
      targetField: "tags",
      suggestions: ["boats"],
    }),
  );
  expect(field("Summary").textContent).toContain("Boats leave at noon.");
  expect(field("Tags").textContent).toContain("boats");
});

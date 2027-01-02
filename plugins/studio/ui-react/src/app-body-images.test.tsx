import { afterEach, beforeEach, expect, it } from "bun:test";
import { EditorView } from "@codemirror/view";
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
import { openImagePicker } from "./body-images";

/** Images pasted into the writing, through the mounted app. */

const { watch, held, settle } = watchRequests();
let studio: MountedStudio;
let entries: EntityDetail[];
/** The uploads the brain has not answered yet, in the order they came. */
let uploads: ((response: Response) => void)[];

const image = "![Harbor wall](entity://image/harbor-wall)";
const uploaded = (): Response => Response.json({ entityId: "harbor-wall" });
const refused = (why: string): Response =>
  Response.json({ error: why }, { status: 400 });

function writing(): EditorView {
  const host = document.querySelector<HTMLElement>(".cm-editor");
  const view = host && EditorView.findFromDOM(host);
  if (!view) throw new Error("No writing");
  return view;
}
const text = (): string => writing().state.doc.toString();
const told = (): string | undefined =>
  document.querySelector("header > span[role=status]")?.textContent;

const notices = (): string | null | undefined =>
  document.querySelector("[data-studio-notices]")?.textContent;

async function paste(at: number, ...names: string[]): Promise<void> {
  const view = writing();
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: {
      files: names.map((name) => new File(["x"], name, { type: "image/png" })),
      getData: () => "",
    },
  });
  await act(async () => {
    view.dispatch({ selection: { anchor: at } });
    view.contentDOM.dispatchEvent(event);
  });
}
async function write(from: number, insert: string): Promise<void> {
  await act(async () =>
    writing().dispatch({
      changes: { from, insert },
      selection: { anchor: from + insert.length },
    }),
  );
}
async function answer(...responses: Response[]): Promise<void> {
  await act(async () =>
    responses.forEach((response) => uploads.shift()?.(response)),
  );
  await settle();
}
async function open(path: string, shown: string): Promise<void> {
  await act(async () => studio.history.push(path));
  await waitForStudio(
    () =>
      document.querySelector(".cm-editor") !== null && text().includes(shown),
  );
  await settle();
}

beforeEach(async () => {
  uploads = [];
  entries = [
    fakeEntry("note", "harbor", { title: "harbor" }, "Boats leave.\n\nLate."),
    fakeEntry("note", "island", { title: "island" }, "Sheep graze."),
  ];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(
      fakeStudio({
        types: [fakeType("note", "Note")],
        entries,
        fields: [{ name: "title", label: "Title", widget: "string" }],
        answer: (url, init) => {
          if (url.pathname.endsWith("/upload"))
            return held(
              new Promise<Response>((resolve) => uploads.push(resolve)),
            );
          if (url.pathname.endsWith("/entities") && init?.method === "POST") {
            entries.push(
              fakeEntry("note", "ferry", { title: "Ferry" }, text()),
            );
            return Promise.resolve(
              Response.json({ entityId: "ferry", jobId: "1" }),
            );
          }
          return undefined;
        },
      }),
    ),
  });
  studio = await mountStudio(api, "/studio/entities/note");
  const mark = document.createElement("div");
  mark.setAttribute("data-studio-root", "");
  mark.setAttribute("data-studio-principal-id", "noor");
  document.body.append(mark);
  await open("/studio/entities/note/harbor", "Boats leave.");
});
afterEach(async () => {
  await studio.close();
});

it("puts a pasted image where its place has moved to, and leaves the cursor", async () => {
  await paste("Boats leave.".length, "harbor-wall.png");
  expect(told()).toBe("Adding the image…");
  await write(0, "Every morning. ");
  await answer(uploaded());
  expect(text()).toBe(`Every morning. Boats leave.\n\n${image}\n\n\n\nLate.`);
  expect(writing().state.selection.main.head).toBe("Every morning. ".length);
  expect(told()).toBeUndefined();
});

it("says that an image was not added when its entry was left before it arrived", async () => {
  await paste("Boats leave.".length, "harbor-wall.png");
  await open("/studio/entities/note/island", "Sheep graze.");
  await answer(uploaded());
  expect(text()).toBe("Sheep graze.");
  expect(notices()).toContain(
    "harbor-wall.png was not added to “harbor”: you left before it was uploaded. It is among your images.",
  );
  await studio.click("Open it");
  await waitForStudio(() => text().includes("Boats leave."));
  await settle();
  expect(text()).toBe("Boats leave.\n\nLate.");
  expect(notices()).toBe("");
});

it("does not lose an image while a new entry is saved for the first time", async () => {
  await open("/studio/entities/note?mode=create", "");
  await studio.input("Title", "Ferry");
  await write(0, "It sails.");
  await paste("It sails.".length, "harbor-wall.png");
  await studio.click("Create");
  await waitForStudio(() =>
    studio.history.location.pathname.endsWith("/note/ferry"),
  );
  await settle();
  await answer(uploaded());
  expect(text()).toBe(`It sails.\n\n${image}\n\n`);
});

it("names every image that failed, until the next one is added", async () => {
  await paste(0, "wall.png", "door.png");
  await answer(refused("too large"), refused("too small"));
  expect(told()).toBe("Could not add wall.png: too large; door.png: too small");
  await paste(0, "harbor-wall.png");
  await answer(uploaded());
  expect(told()).toBeUndefined();
});

async function chooseFile(name: string): Promise<void> {
  await act(async () => openImagePicker(writing()));
  await waitForStudio(
    () => document.querySelector("[data-body-image-picker]") !== null,
  );
  const input = document.querySelector<HTMLInputElement>(
    "[data-body-image-picker] input[type=file]",
  );
  if (!input) throw new Error("No file input");
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [new File(["x"], name, { type: "image/png" })],
  });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

it("adds nothing when the picker is closed while its image uploads", async () => {
  await chooseFile("harbor-wall.png");
  await studio.click("Close");
  await answer(uploaded());
  expect(text()).toBe("Boats leave.\n\nLate.");
  // It is ready for the next image at once.
  await chooseFile("harbor-wall.png");
  await answer(uploaded());
  expect(text()).toContain(image);
  expect(document.querySelector("[data-body-image-picker]")).toBeNull();
});

it("opens an entry with an image whose address has a stray percent sign", async () => {
  entries.push(
    fakeEntry(
      "note",
      "sale",
      { title: "sale" },
      "All gone.\n\n![All of it](entity://image/100%)\n\nThanks.",
    ),
  );

  await open("/studio/entities/note/sale", "Thanks.");

  expect(
    document.querySelector(".cm-live-image-caption")?.textContent,
  ).toContain("All of it");
});

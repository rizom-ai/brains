import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import {
  fakeEntry,
  fakeStudio,
  fakeType,
} from "../../test/fixtures/fake-studio";
import {
  mountStudio,
  type MountedStudio,
} from "../../test/fixtures/mounted-studio";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";

/** An image uploaded in a list of a stored entry, through the mounted app. */

const { watch, held, settle } = watchRequests();
let studio: MountedStudio;
let upload: (response: Response) => void;
let saved: unknown;

const steps = [
  { title: "Dock", note: "At noon." },
  { title: "Sail", note: "At one." },
];

beforeEach(async () => {
  saved = undefined;
  studio = await mountStudio(
    new StudioApi({
      basePath: "/studio",
      fetch: watch(
        fakeStudio({
          types: [fakeType("note", "Note")],
          entries: [
            fakeEntry("note", "harbor", { title: "harbor", steps }),
            fakeEntry("note", "island", { title: "island", steps }),
          ],
          fields: [
            { name: "title", label: "Title", widget: "string" },
            {
              name: "steps",
              label: "Steps",
              widget: "list",
              fields: [
                { name: "title", label: "Name", widget: "string" },
                { name: "note", label: "Note", widget: "string" },
                {
                  name: "image",
                  label: "Image",
                  widget: "image",
                  required: false,
                },
              ],
            },
          ],
          answer: (url, init) => {
            if (url.pathname.endsWith("/upload"))
              return held(
                new Promise<Response>((resolve) => (upload = resolve)),
              );
            if (url.pathname.endsWith("/image-details"))
              return Promise.resolve(Response.json({}, { status: 404 }));
            if (init?.method === "PUT") {
              saved = JSON.parse(String(init.body)).frontmatter.steps;
              return Promise.resolve(
                Response.json({ entityId: "harbor", skipped: false }),
              );
            }
            return undefined;
          },
        }),
      ),
    }),
    "/studio/entities/note/harbor",
  );
  await settle();
  await studio.click("▸Dock");
  await studio.click("▸Sail");
  const input =
    item("Dock").querySelector<HTMLInputElement>("input[type=file]");
  if (!input) throw new Error("No image field");
  Object.defineProperty(input, "files", {
    value: [new File(["x"], "wall.png", { type: "image/png" })],
  });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(item("Dock").textContent).toContain("Uploading wall.png");
});
afterEach(async () => {
  await studio.close();
});

function item(name: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(
    `section[aria-label="${name}"]`,
  );
  if (!found) throw new Error(`No item ${name}`);
  return found;
}
async function write(name: string, value: string): Promise<void> {
  const input = [...item(name).querySelectorAll("label")]
    .find(({ textContent }) => textContent.startsWith("Note"))
    ?.querySelector("input");
  if (!input) throw new Error("No note");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function arrive(): Promise<void> {
  await act(async () => upload(Response.json({ entityId: "wall" })));
  await settle();
}
async function save(): Promise<unknown> {
  await studio.click("Save changes");
  await settle();
  return saved;
}

describe("an image that arrives in a list", () => {
  it("leaves what was written in the other items meanwhile", async () => {
    await write("Sail", "At two.");
    await write("Dock", "At eleven.");
    await arrive();
    expect(item("Dock").textContent).toContain("Uploaded wall.png");
    expect(await save()).toEqual([
      { title: "Dock", note: "At eleven.", image: "wall" },
      { title: "Sail", note: "At two." },
    ]);
  });

  it("goes to its own item, wherever that was moved", async () => {
    await studio.click("Move Dock down");
    expect(item("Dock").textContent).toContain("Uploading wall.png");
    await arrive();
    expect(await save()).toEqual([
      { title: "Sail", note: "At one." },
      { title: "Dock", note: "At noon.", image: "wall" },
    ]);
  });

  it("is said not to be added when its entry was left", async () => {
    await act(async () => studio.history.push("/studio/entities/note/island"));
    await settle();
    await arrive();
    expect(document.body.textContent).not.toContain("Uploaded wall.png");
    expect(
      document.querySelector("[data-studio-notices]")?.textContent,
    ).toContain("wall.png was not added to Image");
  });
});

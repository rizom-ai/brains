import { afterEach, beforeEach, describe, expect, it } from "bun:test";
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
import { StudioApi } from "./api";

/** Images and documents on their own pages, through the mounted app. */

const { watch, held, settle } = watchRequests();
let studio: MountedStudio;
let upload: (response: Response) => void;
/** What the brain holds, by kind and id. */
let titles: Record<"image" | "document", Record<string, string>>;

const file = (kind: "image" | "document", id: string): object => ({
  id,
  title: titles[kind][id],
  alt: "",
  altSource: "fallback",
  description: "",
  format: "PDF",
  filename: `${id}.pdf`,
  contentHash: `hash:${titles[kind][id]}`,
  version: `version:${titles[kind][id]}`,
  updated: "2026-07-01T00:00:00.000Z",
  visibility: "public",
  contents: [],
  usedIn: [],
});
const files = (kind: "image" | "document"): object[] =>
  Object.keys(titles[kind]).map((id) => file(kind, id));

const savedDetails = z.object({ id: z.string(), title: z.string() });

const fetchFiles = (
  url: URL,
  init?: RequestInit,
): Promise<Response> | undefined => {
  const kind = url.pathname.includes("/image-") ? "image" : "document";
  if (url.pathname.endsWith("-details") && init?.method === "PUT") {
    const saved = savedDetails.parse(JSON.parse(String(init.body)));
    titles[kind][saved.id] = saved.title;
    return Promise.resolve(
      Response.json({ version: `version:${saved.title}` }),
    );
  }
  if (url.pathname.endsWith("/upload"))
    return held(new Promise<Response>((resolve) => (upload = resolve)));
  if (url.pathname.endsWith("-library"))
    return Promise.resolve(
      Response.json({
        total: files(kind).length,
        images: files("image"),
        documents: files("document"),
      }),
    );
  if (url.pathname.endsWith("-details"))
    return Promise.resolve(
      Response.json(file(kind, url.searchParams.get("id") ?? "")),
    );
  if (url.pathname.endsWith("/image-preview"))
    return Promise.resolve(new Response(new Uint8Array([1])));
  return undefined;
};

beforeEach(() => {
  titles = {
    image: { wall: "Wall", door: "Door" },
    document: { report: "Report", minutes: "Minutes" },
  };
});
afterEach(async () => {
  await studio.close();
});

async function open(path: string): Promise<void> {
  studio = await mountStudio(
    new StudioApi({
      basePath: "/studio",
      fetch: watch(
        fakeStudio({
          types: [fakeType("note", "Note")],
          entries: [
            fakeEntry("note", "harbor", { title: "Harbor", cover: "wall" }),
          ],
          fields: [
            { name: "title", label: "Title", widget: "string" },
            { name: "cover", label: "Cover", widget: "image" },
          ],
          answer: fetchFiles,
        }),
      ),
    }),
    path,
  );
  await waitForStudio(
    () => document.querySelector("input[type=file]") !== null,
  );
  await settle();
}
async function choose(name: string, type: string): Promise<void> {
  const input = document.querySelector<HTMLInputElement>("input[type=file]");
  if (!input) throw new Error("No upload");
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [new File(["x"], name, { type })],
  });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function arrive(kind: "image" | "document", id: string): Promise<void> {
  titles[kind][id] = id;
  await act(async () => upload(Response.json({ entityId: id })));
  await settle();
}
async function pick(selector: string): Promise<void> {
  await act(async () =>
    document.querySelector<HTMLButtonElement>(selector)?.click(),
  );
  await settle();
}
const details = (): string | null | undefined =>
  document.querySelector("aside[data-studio-media-panel]")?.textContent;
const titleOf = (id: string | undefined): string =>
  titles.image[id ?? ""] ?? titles.document[id ?? ""] ?? "";
const pressed = (): (string | undefined)[] =>
  [
    ...document.querySelectorAll<HTMLElement>(
      "[data-studio-image][aria-pressed=true], [data-studio-document][aria-pressed=true]",
    ),
  ].map(({ dataset }) => dataset["studioImage"] ?? dataset["studioDocument"]);
const title = (): HTMLInputElement | null | undefined =>
  [
    ...document.querySelectorAll(
      "[data-studio-media-panel] label, [data-studio-image-details] label",
    ),
  ]
    .find(({ textContent }) => textContent.startsWith("Title"))
    ?.querySelector("input");
async function writeTitle(value: string): Promise<void> {
  const input = title();
  if (!input) throw new Error("No title");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const question = (): string | null | undefined =>
  document.querySelector('[role="alertdialog"], [role="dialog"]')?.textContent;
const notices = (): string | null | undefined =>
  document.querySelector("[data-studio-notices]")?.textContent;

describe("an upload on its own page", () => {
  it("keeps the image that is being described open", async () => {
    await open("/studio/images");
    await pick("[data-studio-image=wall]");
    await choose("harbor.png", "image/png");
    await writeTitle("Harbor wall at dusk");
    await arrive("image", "harbor");
    expect(pressed()).toEqual(["wall"]);
    expect(title()?.value).toBe("Harbor wall at dusk");
    await studio.click("Open it");
    await settle();
    expect(question()).toContain("Discard unsaved changes?");
    await studio.click("Keep editing");
    await settle();
    expect(title()?.value).toBe("Harbor wall at dusk");
    await studio.click("Open it");
    await studio.click("Discard and continue");
    await settle();
    expect(pressed()).toEqual(["harbor"]);
    expect(document.body.textContent).not.toContain("was uploaded");
  });

  it("opens a new image when nothing else was opened meanwhile", async () => {
    await open("/studio/images");
    await pick("[data-studio-image=wall]");
    await choose("harbor.png", "image/png");
    await arrive("image", "harbor");
    expect(pressed()).toEqual(["harbor"]);
  });

  it("keeps the document that is being titled open", async () => {
    await open("/studio/documents?id=report");
    await choose("budget.pdf", "application/pdf");
    await writeTitle("Field report");
    await arrive("document", "budget");
    expect(pressed()).toEqual(["report"]);
    expect(title()?.value).toBe("Field report");
    await studio.click("Open it");
    await studio.click("Discard and continue");
    await settle();
    expect(pressed()).toEqual(["budget"]);
  });

  it("does not move someone who went elsewhere, and says the file is there", async () => {
    await open("/studio/documents");
    await choose("budget.pdf", "application/pdf");
    await act(async () => studio.history.push("/studio/entities/note"));
    await settle();
    await arrive("document", "budget");
    expect(studio.history.location.pathname).toBe("/studio/entities/note");
    expect(notices()).toContain("budget.pdf was uploaded.");
    await studio.click("Open it");
    await settle();
    expect(pressed()).toEqual(["budget"]);
  });

  it("keeps saying it until the file is open", async () => {
    await open("/studio/documents");
    await choose("budget.pdf", "application/pdf");
    await act(async () => studio.history.push("/studio/images?id=wall"));
    await settle();
    await writeTitle("Seen at dusk");
    await arrive("document", "budget");
    await studio.click("Open it");
    await studio.click("Keep editing");
    await settle();
    expect(title()?.value).toBe("Seen at dusk");
    expect(notices()).toContain("budget.pdf was uploaded.");
    await studio.click("Open it");
    await studio.click("Discard and continue");
    await settle();
    expect(pressed()).toEqual(["budget"]);
    expect(notices()).toBe("");
  });

  it("says elsewhere that a file could not be uploaded", async () => {
    await open("/studio/images");
    await choose("harbor.png", "image/png");
    await act(async () => studio.history.push("/studio/entities/note"));
    await settle();
    await act(async () =>
      upload(Response.json({ error: "Too large" }, { status: 400 })),
    );
    await settle();
    expect(notices()).toContain("harbor.png could not be uploaded: Too large");
  });
});

describe("a document's title while it is written", () => {
  /** The page reads the document again, as it does when it changed. */
  async function readAgain(): Promise<void> {
    await act(async () =>
      studio.client.invalidateQueries({
        queryKey: ["studio", "document-details"],
      }),
    );
    await settle();
  }

  it("is kept when the document changes elsewhere, and says so", async () => {
    await open("/studio/documents?id=report");
    await writeTitle("Field report");
    titles.document["report"] = "Report, final";
    await readAgain();
    expect(title()?.value).toBe("Field report");
    expect(details()).toContain(
      "The title was changed elsewhere to “Report, final”. Yours is kept; saving replaces it.",
    );
    await studio.click("Use the newer one");
    expect(title()?.value).toBe("Report, final");
    expect(details()).not.toContain("changed elsewhere");
  });

  it("follows the document while nothing is written", async () => {
    await open("/studio/documents?id=report");
    titles.document["report"] = "Report, final";
    await readAgain();
    expect(title()?.value).toBe("Report, final");
    expect(details()).not.toContain("changed elsewhere");
  });
});

describe("an unsaved title or description", () => {
  const pages = [
    {
      path: "/studio/images",
      first: "[data-studio-image=wall]",
      other: "[data-studio-image=door]",
      names: ["wall", "door"],
      save: "Save image details",
      otherTitle: "Door",
    },
    {
      path: "/studio/documents",
      first: "[data-studio-document=report]",
      other: "[data-studio-document=minutes]",
      names: ["report", "minutes"],
      save: "Save details",
      otherTitle: "Minutes",
    },
  ];

  it.each(pages)(
    "is not dropped by opening another one on $path without asking",
    async ({ path, first, other, names, otherTitle }) => {
      await open(path);
      await pick(first);
      await writeTitle("Seen at dusk");
      await pick(other);
      expect(question()).toContain("Discard unsaved changes?");
      expect(pressed()).toEqual([names[0]]);
      await studio.click("Keep editing");
      await settle();
      expect(question()).toBeUndefined();
      expect(title()?.value).toBe("Seen at dusk");
      await pick(other);
      await studio.click("Discard and continue");
      await settle();
      expect(pressed()).toEqual([names[1]]);
      expect(title()?.value).toBe(otherTitle);
    },
  );

  it.each(pages)(
    "is asked about when it is put away or left on $path",
    async ({ path, first, names }) => {
      await open(path);
      await pick(first);
      await writeTitle("Seen at dusk");
      await studio.click("Done");
      expect(question()).toContain("Discard unsaved changes?");
      await studio.click("Keep editing");
      await act(async () => studio.history.push("/studio/entities/note"));
      expect(question()).toContain("Discard unsaved changes?");
      await studio.click("Keep editing");
      await settle();
      expect(pressed()).toEqual([names[0]]);
      expect(title()?.value).toBe("Seen at dusk");
    },
  );

  it.each(pages)(
    "asks nothing on $path when nothing was written, or the open one is chosen again",
    async ({ path, first, other, names }) => {
      await open(path);
      await pick(first);
      await writeTitle("Seen at dusk");
      await pick(first);
      expect(question()).toBeUndefined();
      expect(title()?.value).toBe("Seen at dusk");
      await writeTitle(titleOf(names[0]));
      await pick(other);
      expect(question()).toBeUndefined();
      expect(pressed()).toEqual([names[1]]);
    },
  );

  it.each(pages)(
    "asks nothing on $path once it is saved",
    async ({ path, first, other, names, save }) => {
      await open(path);
      await pick(first);
      await writeTitle("Seen at dusk");
      await studio.click(save);
      await settle();
      await pick(other);
      expect(question()).toBeUndefined();
      expect(pressed()).toEqual([names[1]]);
      expect(titleOf(names[0])).toBe("Seen at dusk");
    },
  );

  it("is asked about when the entry that shows the image is left", async () => {
    await open("/studio/entities/note/harbor");
    await writeTitle("Seen at dusk");
    await act(async () => studio.history.push("/studio/documents"));
    expect(question()).toContain("Discard unsaved changes?");
    await studio.click("Keep editing");
    await settle();
    expect(studio.history.location.pathname).toBe(
      "/studio/entities/note/harbor",
    );
    expect(title()?.value).toBe("Seen at dusk");
  });

  it("is asked about when the entry gets no image, or another one", async () => {
    await open("/studio/entities/note/harbor");
    await writeTitle("Seen at dusk");
    await studio.click("Remove");
    expect(question()).toContain("Discard unsaved changes?");
    await studio.click("Keep editing");
    await settle();
    expect(title()?.value).toBe("Seen at dusk");

    let picking = 0;
    document
      .querySelector("input[type=file]")
      ?.addEventListener("click", () => (picking += 1));
    await studio.click("Change");
    expect(question()).toContain("Discard unsaved changes?");
    expect(picking).toBe(0);
    await studio.click("Discard and continue");
    expect(picking).toBe(1);
    expect(title()?.value).toBe("Seen at dusk");

    await studio.click("Remove");
    await studio.click("Discard and continue");
    await settle();
    expect(document.querySelector("[data-studio-image-details]")).toBeNull();
  });

  it("asks nothing in an entry whose image has nothing written", async () => {
    await open("/studio/entities/note/harbor");
    await studio.click("Remove");
    expect(question()).toBeUndefined();
    expect(document.querySelector("[data-studio-image-details]")).toBeNull();
  });

  it("cannot be started while another image is on its way to the entry", async () => {
    await open("/studio/entities/note/harbor");
    expect(title()?.closest("[inert]")).toBeNull();
    await choose("dusk.png", "image/png");
    expect(title()?.closest("[inert]")).not.toBeNull();
    await act(async () => upload(Response.json({}, { status: 500 })));
    await settle();
    expect(title()?.closest("[inert]")).toBeNull();
  });

  it("goes with an image that is deleted", async () => {
    await open("/studio/images");
    await pick("[data-studio-image=wall]");
    await writeTitle("Seen at dusk");
    await studio.click("Delete image");
    await studio.click("Delete");
    await settle();
    expect(question()).toBeUndefined();
    expect(pressed()).toEqual([]);
    expect(details()).toBeUndefined();
  });

  it("puts the cursor back in the field after Keep editing", async () => {
    await open("/studio/images");
    await pick("[data-studio-image=wall]");
    const field = title();
    await act(async () => field?.focus());
    await writeTitle("Seen at dusk");
    await act(async () => {
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
    });
    await pick("[data-studio-image=door]");
    // A frame may be drawn before the question has left the page.
    globalThis.requestAnimationFrame = (draw): number => {
      draw(0);
      return 0;
    };
    await studio.click("Keep editing");
    await settle();
    expect(question()).toBeUndefined();
    expect(document.activeElement === field).toBe(true);
  });
});

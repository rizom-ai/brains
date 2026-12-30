import { describe, expect, it } from "bun:test";
import { sha256Hex } from "@brains/utils/hash";
import {
  openEditor,
  reply,
  type Answer,
  type Asked,
  type EditorPageOptions,
} from "./editor-page";
import { openMade } from "./made-page";

const MINE = "# Mine\n\n## My own screen\n";
const CHANGED = "# Mine, changed\n\n## Another screen\n";
const MAKE = 'button[type="submit"]';
const EDIT = "b".repeat(64);
const KEPT = "paperstage-writing";
const token = (n: number): string => String(n).repeat(64);
const key = (n: number): string => sha256Hex(token(n));

/** A server that gives a new token each time it is asked for one. */
function server(more: (asked: Asked) => Answer | undefined = () => undefined): {
  answers: NonNullable<EditorPageOptions["answers"]>;
} {
  let tokens = 0;
  return {
    answers: (asked): Answer | undefined => {
      if (asked.address !== "/write/token") return more(asked);
      tokens += 1;
      return reply({ token: token(tokens) });
    },
  };
}

describe("the draft of a talk being made", () => {
  it("is still in this browser when the post never got an answer", async () => {
    const storage = new Map<string, string>();
    const page = await openEditor({ ...server(), storage });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    expect(page.posted).toEqual([{ token: token(1), markdown: MINE }]);
    page.away();

    const again = await openEditor({ ...server(), storage });
    expect(again.text.value).toBe(MINE);
    expect(again.shown("[data-draft-back]")).toBe(true);
    // Made again as it was, it goes with the token it went with: the server
    // answers with the talk it made of it, if it did.
    await again.press(MAKE);
    expect(again.posted).toEqual([{ token: token(1), markdown: MINE }]);
  });

  it("is forgotten on the page of the talk that was made of it", async () => {
    const storage = new Map<string, string>();
    const page = await openEditor({ ...server(), storage });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    page.away();
    await openMade(storage, key(1));
    expect(storage.has(KEPT)).toBe(false);
    const next = await openEditor({ ...server(), storage });
    expect(next.shown("[data-starter]")).toBe(true);
  });

  it("is not forgotten on another talk's page, nor once it was written on", async () => {
    const storage = new Map<string, string>();
    const page = await openEditor({ ...server(), storage });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    await openMade(storage, key(9));
    expect(storage.get(KEPT)).toContain("Mine");
    await page.back();
    await page.type(CHANGED);
    await openMade(storage, key(1));
    expect(storage.get(KEPT)).toContain("Mine, changed");
  });
});

describe("the editor, back from the talk it made", () => {
  it("makes another talk of a changed outline, with a token of its own", async () => {
    const storage = new Map<string, string>();
    const page = await openEditor({ ...server(), storage });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    page.away();
    await openMade(storage, key(1));
    await page.back();
    expect(page.find(MAKE).hasAttribute("disabled")).toBe(false);
    await page.type(CHANGED);
    await page.press(MAKE);
    expect(page.posted).toEqual([
      { token: token(1), markdown: MINE },
      { token: token(2), markdown: CHANGED },
    ]);
  });

  it("sends an unchanged outline with the same token, so no second talk is made of it", async () => {
    const page = await openEditor(server());
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    await page.back();
    await page.press(MAKE);
    expect(page.posted).toEqual([
      { token: token(1), markdown: MINE },
      { token: token(1), markdown: MINE },
    ]);
  });

  it("does not keep the talk it made as a draft again", async () => {
    const storage = new Map<string, string>();
    const page = await openEditor({ ...server(), storage });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    page.away();
    await openMade(storage, key(1));
    await page.back();
    page.away();
    expect(storage.has(KEPT)).toBe(false);
  });

  it("saves an edited talk again, over the version it saved", async () => {
    const page = await openEditor({
      ...server(({ address }) =>
        address === "/paperstage/edit"
          ? reply({ markdown: MINE, version: "v1" })
          : reply({ saved: 1, version: "v2" }),
      ),
      edit: EDIT,
    });
    await page.type(CHANGED);
    await page.press(MAKE);
    expect(page.visited).toEqual([`/paperstage/${EDIT}`]);
    await page.back();
    await page.type(MINE);
    await page.press(MAKE);
    expect(page.asked.at(-1)?.body).toMatchObject({
      version: "v2",
      markdown: MINE,
    });
  });
});

describe("a page drawn again because no talk could be made", () => {
  const refused = {
    token: token(5),
    outline: MINE,
    notice: "There is no room for new paperstages right now.",
  };

  it("tries the same outline again with the token it went with", async () => {
    const page = await openEditor({ ...server(), ...refused });
    await page.press(MAKE);
    expect(page.posted).toEqual([{ token: token(5), markdown: MINE }]);
  });

  it("asks for a new token when the server had no more use for the one it went with", async () => {
    const page = await openEditor({
      ...server(),
      ...refused,
      token: "",
      storage: new Map([
        [
          KEPT,
          JSON.stringify({
            markdown: MINE,
            at: Date.parse("2026-12-10T11:59:00Z"),
            sent: token(5),
          }),
        ],
      ]),
    });
    await page.press(MAKE);
    expect(page.posted).toEqual([{ token: token(1), markdown: MINE }]);
  });

  it("asks for a token of its own once the outline is changed", async () => {
    const page = await openEditor({ ...server(), ...refused });
    await page.type(CHANGED);
    await page.press(MAKE);
    expect(page.posted).toEqual([{ token: token(1), markdown: CHANGED }]);
  });
});

describe("Make, pressed twice", () => {
  it("goes once while its token is asked for and while the page is on its way", async () => {
    let answer: (response: Response) => void = () => {};
    const page = await openEditor({
      answers: ({ address }) =>
        address === "/write/token"
          ? new Promise<Response>((resolve) => {
              answer = resolve;
            })
          : undefined,
    });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    await page.press(MAKE);
    expect(page.find(MAKE).hasAttribute("disabled")).toBe(true);
    answer(reply({ token: token(1) }));
    await page.wait(0);
    await page.press(MAKE);
    expect(page.posted).toHaveLength(1);
    expect(
      page.asked.filter(({ address }) => address === "/write/token"),
    ).toHaveLength(1);
  });

  it("can be pressed again when no token came", async () => {
    const page = await openEditor({
      answers: ({ address }) =>
        address === "/write/token" ? new Error("offline") : undefined,
    });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    expect(page.find(MAKE).hasAttribute("disabled")).toBe(false);
    expect(page.said("[data-edit-notice]")).toBe(
      "That didn't go through. Try again.",
    );
    expect(page.posted).toEqual([]);
  });

  it("is free again when the outline outgrew the limit while its token was asked for", async () => {
    let answer: (response: Response) => void = () => {};
    const page = await openEditor({
      answers: ({ address }) =>
        address === "/write/token"
          ? new Promise<Response>((resolve) => {
              answer = resolve;
            })
          : undefined,
    });
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.press(MAKE);
    await page.type("x".repeat(60_001));
    answer(reply({ token: token(1) }));
    await page.wait(0);
    expect(page.posted).toEqual([]);
    expect(page.find(MAKE).hasAttribute("disabled")).toBe(false);
  });
});

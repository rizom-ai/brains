import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { OWNER_LOGIC, minePage, pastedPage } from "../src/page";
import { pastedPaperstageSchema } from "../src/paste";

const KEY = "c".repeat(64);

const talk = (
  expiresAt?: string,
): ReturnType<typeof pastedPaperstageSchema.parse> =>
  pastedPaperstageSchema.parse({
    id: `paperstage-paste-${KEY}`,
    entityType: "paperstage",
    content: "# A talk\n\n## One\n\nWords.\n",
    contentHash: "x",
    created: "2026-12-01T00:00:00.000Z",
    updated: "2026-12-01T00:00:00.000Z",
    visibility: "restricted",
    metadata: {
      title: "A talk",
      slug: "a-talk",
      status: "draft",
      ...(expiresAt ? { expiresAt } : {}),
    },
  });

const page = (owner: boolean, expiresAt?: string, isNew = false): string =>
  pastedPage({
    paperstage: talk(expiresAt),
    key: KEY,
    origin: "https://paperstage.test",
    themeCSS: "",
    isNew,
    owner,
  });

/** The note over the talk: its opening tag, and all of it. */
const noteOf = (html: string): { open: string; all: string } => {
  const at = html.indexOf('<aside class="ps-paste-note"');
  return {
    open: html.slice(at, html.indexOf(">", at) + 1),
    all: html.slice(at, html.indexOf("</aside>", at)),
  };
};

describe("the owner's controls on a talk's page", () => {
  it("are hidden from anyone the talk is sent to, until this browser proves it made it", () => {
    for (const html of [
      page(false, "2027-01-01T00:00:00.000Z"),
      page(false, "2027-01-01T00:00:00.000Z", true),
      page(false),
    ]) {
      const note = noteOf(html);
      expect(note.open).toContain("data-owner-only");
      expect(note.open).toContain("hidden");
    }
    // What they hold: Kept until, Keep it, Edit.
    const note = noteOf(page(false, "2027-01-01T00:00:00.000Z")).all;
    expect(note).toContain("Kept until");
    expect(note).toContain(`href="/paperstage/claim?link=${KEY}"`);
    expect(note).toContain(`href="/write?edit=${KEY}"`);
  });

  it("show at once to the signed-in owner", () => {
    for (const html of [page(true, "2027-01-01T00:00:00.000Z"), page(true)]) {
      const note = noteOf(html);
      expect(note.open).not.toContain("hidden");
      expect(note.all).toContain(`href="/write?edit=${KEY}"`);
    }
  });
});

describe("whether this browser made a talk", () => {
  const madeHere: (tokens: unknown, key: string) => Promise<boolean> =
    new Function("crypto", "TextEncoder", `${OWNER_LOGIC}; return madeHere;`)(
      globalThis.crypto,
      TextEncoder,
    );
  const token = "d".repeat(64);
  const key = createHash("sha256").update(token).digest("hex");

  it("is proven by a token it kept whose SHA-256 is the talk's key", async () => {
    expect(await madeHere([token], key)).toBe(true);
    expect(await madeHere(["e".repeat(64), token], key)).toBe(true);
  });

  it("is not proven by any other token, or by what is not a list of them", async () => {
    expect(await madeHere(["e".repeat(64)], key)).toBe(false);
    expect(await madeHere([], key)).toBe(false);
    expect(await madeHere("nope", key)).toBe(false);
    expect(await madeHere([42], key)).toBe(false);
  });
});

describe("Edit for anyone but the owner", () => {
  it("says only the owner can edit it, and offers to sign in as the owner", () => {
    const html = minePage({
      themeCSS: "",
      mine: undefined,
      query: new URLSearchParams(`edit=${KEY}`),
    });
    expect(html).toContain("Only its owner can edit this paperstage");
    expect(html).toContain(
      "If it's yours, sign in with the email you kept it with",
    );
    expect(html).toContain(`name="edit" value="${KEY}"`);
    expect(html).not.toContain("<h1>Sign in</h1>");
  });

  it("tells a signed-in visitor who does not own it the same", () => {
    const html = minePage({
      themeCSS: "",
      mine: [{ key: "f".repeat(64), title: "Mine" }],
      query: new URLSearchParams(`edit=${KEY}`),
    });
    expect(html).toContain("Only its owner can edit this paperstage");
  });

  it("is a plain sign-in without a talk to edit", () => {
    const html = minePage({
      themeCSS: "",
      mine: undefined,
      query: new URLSearchParams(""),
    });
    expect(html).toContain("<h1>Sign in</h1>");
    expect(html).not.toContain("Only its owner");
  });
});

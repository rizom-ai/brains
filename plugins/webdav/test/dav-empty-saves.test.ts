import { describe, expect, it } from "bun:test";
import { SAVE_HOLD_MS } from "../src/dav-holds";
import { dest, doc, drive, type As, type Drive } from "./drive";
import { fakeBrain, type FakeBrain } from "./fake-brain";
import { entity } from "./fake-reader";

const NOTE = "/dav/readme.md";
const ORIGINAL = doc("Readme");
const EDITED = doc("Readme, edited");
const laptop: As = { user: "laptop" };
const desktop: As = { user: "desktop" };

function library(): FakeBrain {
  return fakeBrain([
    entity("note", "readme", { content: ORIGINAL }),
    entity("locked", "rules", { content: doc("Rules") }),
  ]);
}

function stored(brain: FakeBrain, id = "readme"): string | undefined {
  return brain.entities.find((candidate) => candidate.id === id)?.content;
}

/** Another writer changes the note: Studio, an agent, a file import. */
function editInBrain(brain: FakeBrain, text: string): void {
  const index = brain.entities.findIndex(({ id }) => id === "readme");
  const current = brain.entities[index];
  if (!current) throw new Error("No such entity");
  brain.entities[index] = {
    ...current,
    content: text,
    contentHash: "hash-from-studio",
  };
}

/** The ETag and size a listing gives a file. */
async function listed(
  dav: Drive,
  as?: As,
): Promise<{ etag: string; size: number }> {
  const response = await dav("PROPFIND", NOTE, {
    headers: { depth: "0" },
    ...(as && { as }),
  });
  const xml = await response.text();
  return {
    etag: (/<D:getetag>([^<]*)</.exec(xml)?.[1] ?? "").replaceAll(
      "&quot;",
      '"',
    ),
    size: Number(/<D:getcontentlength>(\d+)</.exec(xml)?.[1]),
  };
}

/** The lock token a client takes before it saves. */
async function lockToken(dav: Drive): Promise<string> {
  const lock = await dav("LOCK", NOTE, { body: "<lockinfo/>" });
  expect(lock.status).toBe(200);
  return lock.headers.get("lock-token") ?? "";
}

describe("An empty save over an existing entry", () => {
  it.each([
    ["no bytes", ""],
    ["only blank lines", " \r\n\n"],
    ["only a byte order mark", "\uFEFF"],
    ["a header with nothing in it", "---\n---\n"],
  ])("keeps the entry's text: %s", async (_name, body) => {
    const brain = library();
    const dav = drive(brain);
    const etag = (await dav("GET", NOTE)).headers.get("etag") ?? "";

    const blind = await dav("PUT", NOTE, { body });
    const named = await dav("PUT", NOTE, {
      body,
      headers: { "if-match": etag },
    });

    // Taken, so the client goes on to send the text; and no ETag, as the
    // stored version is not what it sent.
    expect([blind.status, named.status]).toEqual([204, 204]);
    expect(named.headers.get("etag")).toBeNull();
    expect(stored(brain)).toBe(ORIGINAL);
    expect(brain.updates).toEqual([]);
    expect(brain.audit).toEqual([]);
  });

  it("is shown back to the client that sent it, to nobody else, and not for long", async () => {
    const brain = library();
    const clock = { now: 1_800_000_000_000 };
    const dav = drive(brain, clock);

    await dav("PUT", NOTE, { as: laptop, body: "" });

    // A client that checks its upload finds the size it sent.
    expect((await listed(dav, laptop)).size).toBe(0);
    expect(await (await dav("GET", NOTE, { as: desktop })).text()).toBe(
      ORIGINAL,
    );
    clock.now += SAVE_HOLD_MS;
    expect(await (await dav("GET", NOTE, { as: laptop })).text()).toBe(
      ORIGINAL,
    );
  });

  it("is still refused where the save itself would be", async () => {
    const brain = library();
    const dav = drive(brain);

    const older = await dav("PUT", NOTE, {
      body: "",
      headers: { "if-match": '"some-older-hash"' },
    });
    const taken = await dav("PUT", NOTE, {
      body: "",
      headers: { "if-none-match": "*" },
    });
    const denied = await dav("PUT", "/dav/locked/rules.md", { body: "" });

    expect([older.status, taken.status, denied.status]).toEqual([
      412, 412, 403,
    ]);
    expect(stored(brain, "rules")).toBe(doc("Rules"));
  });

  it("keeps the text when an empty temporary file is renamed onto it", async () => {
    const brain = library();
    const dav = drive(brain);
    await dav("PUT", "/dav/.readme.md.tmp", { body: "" });

    const moved = await dav("MOVE", "/dav/.readme.md.tmp", {
      headers: dest(NOTE),
    });

    expect(moved.status).toBe(204);
    expect(stored(brain)).toBe(ORIGINAL);
  });

  it("stores the empty file a sync client sends: it sends whole files only", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("PUT", NOTE, {
      body: "",
      headers: { "x-brain-sync": "1", "if-match": '"hash-note-readme"' },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get("x-brain-stored")).toBe("as-sent");
    expect(stored(brain)).toBe("");
  });
});

describe("A client that empties a file and then writes it", () => {
  it("saves the text when it names no version", async () => {
    const brain = library();
    const dav = drive(brain);
    await dav("GET", NOTE);

    expect((await dav("PUT", NOTE, { body: "" })).status).toBe(204);
    const written = await dav("PUT", NOTE, { body: EDITED });

    expect(written.status).toBe(204);
    expect(stored(brain)).toBe(EDITED);
    expect(brain.conflicts).toEqual([]);
    expect((await listed(dav)).size).toBe(EDITED.length);
    // The empty save is over: a delete now is the person's.
    expect((await dav("DELETE", NOTE)).status).toBe(204);
  });

  it("saves the text over the version it read before emptying the file", async () => {
    const brain = library();
    const dav = drive(brain);
    const etag = (await dav("GET", NOTE)).headers.get("etag") ?? "";
    const headers = { "if-match": etag };

    expect((await dav("PUT", NOTE, { body: "", headers })).status).toBe(204);
    const written = await dav("PUT", NOTE, { body: EDITED, headers });

    expect(written.status).toBe(204);
    expect(stored(brain)).toBe(EDITED);
  });

  it("saves the text over the version the drive lists after the empty save", async () => {
    const brain = library();
    const dav = drive(brain);
    const { etag } = await listed(dav);
    await dav("PUT", NOTE, { body: "", headers: { "if-match": etag } });

    const between = await listed(dav);
    expect(between.size).toBe(0);
    expect(between.etag).not.toBe(etag);
    const written = await dav("PUT", NOTE, {
      body: EDITED,
      headers: { "if-match": between.etag },
    });

    expect(written.status).toBe(204);
    expect(stored(brain)).toBe(EDITED);
    expect(brain.conflicts).toEqual([]);
  });

  it("saves the text under the lock it holds throughout", async () => {
    const brain = library();
    const dav = drive(brain);
    const token = await lockToken(dav);
    const headers = { if: `(${token})` };

    const statuses = [
      (await dav("PUT", NOTE, { body: "", headers })).status,
      (await dav("PROPPATCH", NOTE, { body: "<x/>", headers })).status,
      (await dav("HEAD", NOTE)).status,
      (await dav("PUT", NOTE, { body: EDITED, headers })).status,
      (await dav("PROPPATCH", NOTE, { body: "<x/>", headers })).status,
      (await dav("UNLOCK", NOTE, { headers: { "lock-token": token } })).status,
    ];

    expect(statuses).toEqual([204, 207, 200, 204, 207, 204]);
    expect(stored(brain)).toBe(EDITED);
    expect(await (await dav("GET", NOTE)).text()).toBe(EDITED);
  });

  it("answers the text it had before as saved", async () => {
    const brain = library();
    const dav = drive(brain);
    await dav("PUT", NOTE, { body: "" });

    const written = await dav("PUT", NOTE, { body: ORIGINAL });

    expect(written.status).toBe(204);
    expect(written.headers.get("etag")).toBe('"hash-note-readme"');
    expect((await listed(dav)).size).toBe(ORIGINAL.length);
  });

  it("does not write over a change made between the two", async () => {
    const brain = library();
    const dav = drive(brain);
    // It never read the file: the version it emptied is the one it is over.
    await dav("PUT", NOTE, { body: "" });
    editInBrain(brain, doc("Studio"));

    const written = await dav("PUT", NOTE, { body: EDITED });

    expect(written.status).toBe(204);
    expect(stored(brain)).toBe(doc("Studio"));
    expect(brain.conflicts.map(({ text }) => text)).toEqual([EDITED]);
  });

  it("keeps only the text as a conflict when it was over an older version", async () => {
    const brain = library();
    const dav = drive(brain);
    await dav("GET", NOTE);
    editInBrain(brain, doc("Studio"));

    await dav("PUT", NOTE, { body: "" });
    expect(brain.conflicts).toEqual([]);
    await dav("PUT", NOTE, { body: EDITED });

    expect(stored(brain)).toBe(doc("Studio"));
    expect(brain.conflicts.map(({ text }) => text)).toEqual([EDITED]);
  });

  it("creates a new file empty and then fills it", async () => {
    const brain = library();
    const dav = drive(brain);

    const created = await dav("PUT", "/dav/new.md", { body: "" });
    expect(created.status).toBe(201);
    expect(stored(brain, "new")).toBe("");
    // Emptied again, it is as empty as it was.
    const again = await dav("PUT", "/dav/new.md", { body: "" });
    expect(again.status).toBe(204);
    expect(again.headers.get("etag")).toBe(created.headers.get("etag"));

    const written = await dav("PUT", "/dav/new.md", {
      body: EDITED,
      headers: { "if-match": created.headers.get("etag") ?? "" },
    });
    expect(written.status).toBe(204);
    expect(stored(brain, "new")).toBe(EDITED);
  });
});

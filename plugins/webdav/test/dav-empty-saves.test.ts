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

const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  ),
  (char) => char.charCodeAt(0),
);
const PDF = Uint8Array.from(
  new TextEncoder().encode(
    "%PDF-1.7\n1 0 obj << /Type /Pages /Count 2 >> endobj\n%%EOF\n",
  ),
);
const OLD_REF = `asset://sha256/${"b".repeat(64)}` as const;

/** A brain with an image and a PDF it stores by their bytes. */
function files(): FakeBrain {
  return fakeBrain(
    [
      entity("image", "cover", {
        content: OLD_REF,
        metadata: { format: "png" },
      }),
      entity("document", "report", {
        content: OLD_REF,
        metadata: { mimeType: "application/pdf", filename: "report.pdf" },
      }),
      entity("titled", "old", { content: doc("Old") }),
      entity("locked", "rules", { content: doc("Rules") }),
    ],
    ["note", "image", "document", "titled", "locked"],
    { [OLD_REF]: Uint8Array.from([1, 2, 3]) },
  );
}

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

  it.each([
    ["an image", "/dav/image/cover.png", "cover", PNG],
    ["a PDF", "/dav/document/report.pdf", "report", PDF],
  ])(
    "keeps the bytes of %s, and takes the ones that follow",
    async (_name, path, id, bytes) => {
      const brain = files();
      const dav = drive(brain);
      const etag = (await dav("GET", path)).headers.get("etag") ?? "";

      const emptied = await dav("PUT", path, {
        body: "",
        headers: { "if-match": etag },
      });

      expect(emptied.status).toBe(204);
      expect(emptied.headers.get("etag")).toBeNull();
      expect(stored(brain, id)).toBe(OLD_REF);
      expect(brain.updates).toEqual([]);
      // A client that checks its upload finds the size it sent.
      expect((await dav("HEAD", path)).headers.get("content-length")).toBe("0");

      const written = await dav("PUT", path, { body: bytes });
      expect(written.status).toBe(204);
      expect(
        new Uint8Array(await (await dav("GET", path)).arrayBuffer()),
      ).toEqual(bytes);
    },
  );

  it("refuses an empty image where the save itself would be, and a sync client's", async () => {
    const brain = files();
    const dav = drive(brain);
    const empty = async (
      path: string,
      headers: Record<string, string> = {},
    ): Promise<number> =>
      (await dav("PUT", path, { body: "", headers })).status;

    expect([
      await empty("/dav/image/cover.png", { "if-match": '"some-older-hash"' }),
      await empty("/dav/image/cover.png", { "if-none-match": "*" }),
      await empty("/dav/image/cover.png", { "x-brain-sync": "1" }),
      await empty("/dav/image/new.png", { "x-brain-sync": "1" }),
    ]).toEqual([412, 412, 422, 422]);
    expect(stored(brain, "cover")).toBe(OLD_REF);
  });

  it("does not write bytes over an image changed after it was emptied", async () => {
    const brain = files();
    const dav = drive(brain);
    await dav("PUT", "/dav/image/cover.png", { body: "" });
    const index = brain.entities.findIndex(({ id }) => id === "cover");
    const current = brain.entities[index];
    if (!current) throw new Error("No such entity");
    brain.entities[index] = { ...current, contentHash: "hash-from-studio" };

    const written = await dav("PUT", "/dav/image/cover.png", { body: PNG });

    expect(written.status).toBe(409);
    expect(stored(brain, "cover")).toBe(OLD_REF);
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

  it("goes on saving a file it made that way, and can delete it", async () => {
    const brain = files();
    const dav = drive(brain);
    const path = "/dav/titled/new.md";

    const saves = [];
    for (const body of ["", doc("One"), doc("Two")])
      saves.push((await dav("PUT", path, { body })).status);

    expect(saves).toEqual([201, 201, 204]);
    expect(stored(brain, "new")).toBe(doc("Two"));
    expect(brain.conflicts).toEqual([]);
    expect((await dav("DELETE", path)).status).toBe(204);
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

  describe.each([
    ["an image", "image", "new.png", PNG],
    ["a PDF", "document", "new.pdf", PDF],
    [
      "a text file that is not valid empty",
      "titled",
      "new.md",
      new TextEncoder().encode(doc("New")),
    ],
  ])("that creates %s", (_name, type, name, bytes) => {
    const path = `/dav/${type}/${name}`;
    const open = (clock?: {
      now: number;
    }): { brain: FakeBrain; dav: Drive } => {
      const brain = files();
      return { brain, dav: drive(brain, clock) };
    };
    const folder = async (dav: Drive, as: As): Promise<string> =>
      (
        await dav("PROPFIND", `/dav/${type}/`, {
          as,
          headers: { depth: "1" },
        })
      ).text();

    it("takes the empty file, stores nothing, and creates it from the save that follows", async () => {
      const { brain, dav } = open();

      const created = await dav("PUT", path, { body: "" });
      expect(created.status).toBe(201);
      expect(stored(brain, "new")).toBeUndefined();
      const lock = await dav("LOCK", path, { body: "<lockinfo/>" });
      expect(lock.status).toBe(200);
      const written = await dav("PUT", path, {
        body: bytes,
        headers: { if: `(${lock.headers.get("lock-token")})` },
      });

      expect(written.status).toBe(201);
      expect(stored(brain, "new")).toBeDefined();
      expect(
        new Uint8Array(await (await dav("GET", path)).arrayBuffer()),
      ).toEqual(bytes);
      expect((await folder(dav, laptop)).split(name)).toHaveLength(3);
    });

    it("lists the empty file to the client that sent it, to nobody else, and not for long", async () => {
      const clock = { now: 1_800_000_000_000 };
      const { dav } = open(clock);
      await dav("PUT", path, { as: laptop, body: "" });

      const own = await dav("PROPFIND", path, {
        as: laptop,
        headers: { depth: "0" },
      });
      expect(own.status).toBe(207);
      expect(await own.text()).toContain(
        "<D:getcontentlength>0</D:getcontentlength>",
      );
      expect(await folder(dav, laptop)).toContain(name);
      expect(await (await dav("GET", path, { as: laptop })).text()).toBe("");
      expect(await folder(dav, desktop)).not.toContain(name);
      expect((await dav("GET", path, { as: desktop })).status).toBe(404);
      clock.now += SAVE_HOLD_MS;
      expect(await folder(dav, laptop)).not.toContain(name);
      expect((await dav("GET", path, { as: laptop })).status).toBe(404);
    });

    it("drops the empty file when the client deletes it", async () => {
      const { dav } = open();
      await dav("PUT", path, { body: "" });
      expect((await dav("DELETE", path)).status).toBe(204);
      expect((await dav("GET", path)).status).toBe(404);
      expect((await dav("DELETE", path)).status).toBe(404);
    });

    it("does not write over a file somebody else made meanwhile", async () => {
      const { brain, dav } = open();
      const created = await dav("PUT", path, { as: laptop, body: "" });
      expect(created.status).toBe(201);
      await dav("PUT", path, { as: desktop, body: bytes });
      const theirs = stored(brain, "new");

      const late = await dav("PUT", path, {
        as: laptop,
        body: type === "titled" ? doc("Mine") : Uint8Array.from([...bytes, 10]),
      });
      // Text is kept as a conflict, bytes are refused, as over any newer one.
      expect(late.status).toBe(type === "titled" ? 204 : 409);
      expect(stored(brain, "new")).toBe(theirs);
      expect(brain.conflicts).toHaveLength(type === "titled" ? 1 : 0);
    });
  });

  it("keeps a folder it made for the file until the file is there", async () => {
    const brain = files();
    const dav = drive(brain);
    expect((await dav("MKCOL", "/dav/image/trip")).status).toBe(201);
    expect(
      (await dav("PUT", "/dav/image/trip/new.png", { body: "" })).status,
    ).toBe(201);
    expect(
      (await dav("PUT", "/dav/image/trip/new.png", { body: PNG })).status,
    ).toBe(201);
  });

  it("is refused a new empty file it may not create", async () => {
    const brain = files();
    const dav = drive(brain);
    const statuses = async (...paths: string[]): Promise<number[]> =>
      Promise.all(
        paths.map(
          async (path) => (await dav("PUT", path, { body: "" })).status,
        ),
      );
    expect(
      await statuses(
        "/dav/titled/new.png",
        "/dav/image/missing/new.png",
        "/dav/locked/new.md",
      ),
    ).toEqual([403, 409, 403]);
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

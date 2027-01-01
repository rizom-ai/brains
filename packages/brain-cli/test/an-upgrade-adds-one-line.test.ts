import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createClient } from "@libsql/client";
import type { App } from "@brains/app";
import type { Shell } from "@brains/core";
import { entitiesRestatedChannel, SYSTEM_CHANNELS } from "@brains/plugins";
import { createTestDirectory, waitUntil } from "@brains/test-utils";
import { computeContentHash } from "@brains/utils/hash";
import { updateFrontmatterField } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { createFullPresetApp } from "./helpers/full-preset-app";
import {
  MockLoadAIService,
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * Releases before events, decisions and insights had an audience of their
 * own wrote no line for a public one. The first start after that writes
 * `visibility: public` into those files, on one whole brain: one line each,
 * whatever way its author wrote the file, and nothing else anywhere.
 */

const LINE = /^visibility: public\r?\n/mu;
const LAST_WRITTEN = Date.UTC(2026, 0, 1);

/** Each file as it is after the upgrade; before it, the line is not there. */
const upgraded: Record<string, string> = {
  "event/stored-form.md": `---
title: Fair
start: '2030-05-07T14:00:00+02:00'
visibility: public
---
Bring something warm.
`,
  "event/double-quotes.md": `---
title: "Harbor walk"
start: "2030-05-07T14:00:00+02:00"
end: "2030-05-07T15:30:00+02:00"
excludedDates:
  - "2030-05-13"
visibility: public
---
Bring something warm.
`,
  "event/unquoted.md": `---
title: Harbor walk
start: 2030-05-07T14:00:00+02:00
end: 2030-05-07T15:30:00+02:00
url: https://example.org/walk
visibility: public
---
Bring something warm.
`,
  "event/day-alone.md": `---
title: Harbor walk
start: 2030-05-07
visibility: public
---
Bring something warm.
`,
  "event/blank-lines.md": `---

title: Harbor walk

start: '2030-05-07T14:00:00+02:00'
visibility: public

---


Bring something warm.


And a lamp.`,
  "event/comments.md": `---
# The one by the water
title: Harbor walk # not the hill walk
start: '2030-05-07T14:00:00+02:00'
location: >-
  The old crane,
  north side
visibility: public
# end: to be decided
---
Bring something warm.
`,
  "event/own-keys.md": `---
mood: calm
location:   The old crane
code: 01234
tags: [water, evening]
id: 2030-harbor
created: 01/02/2026
start: '2030-05-07T14:00:00+02:00'
price: 1.10
status: done
title: Harbor walk
visibility: public
---
Bring something warm.
`,
  "event/windows.md": [
    "---",
    "title: Harbor walk",
    'start: "2030-05-07T14:00:00+02:00"',
    "mood: calm",
    "visibility: public",
    "---",
    "",
    "Bring something warm.",
    "",
    "And a lamp.",
    "",
  ].join("\r\n"),
  "event/byte-order-mark.md": `\uFEFF---
title: Harbor walk
start: "2030-05-07T14:00:00+02:00"
visibility: public
---
Bring something warm.
`,
  "event/notes-empty.md": `---
start: "2030-05-07T14:00:00+02:00"
title: Harbor walk
visibility: public
---`,
  "decision/team-sample.md": `---
conversationId: team-poc-sync
channelName: team-poc
interfaceType: discord
startedAt: "2026-05-06T10:00:00.000Z"
endedAt: "2026-05-06T10:18:00.000Z"
status: active
visibility: public
---

# Add summaries to the core preset

Conversations are first-class team memory.
`,
  "decision/field-not-kept.md": `---
status: active
decidedByAliases:
  - external:discord_mira
author: Noor
visibility: public
---
# Meet on Mondays

It suits everyone.
`,
  "decision/people.md": `---
status: active
decidedBy: ['user:usr_mira']
decidedByAliases: ['external:discord_mira']
visibility: public
---
# Meet on Mondays

It suits everyone.

## People

### Decided by

- user:usr_mira — Mira
  - also: external:discord_mira
`,
  "decision/people-and-prose.md": `---
status: active
decidedBy:
  - 'user:usr_mira'
decidedByAliases:
  - 'external:discord_mira'
visibility: public
---
# Meet on Mondays

It suits everyone.

## People

### Decided by

- user:usr_mira — Mira
  - also: external:discord_mira

Mira called the painter on Monday.
`,
  "decision/windows.md": [
    "---",
    "# Ours",
    'status: "active"',
    "visibility: public",
    "---",
    "# Meet on Mondays",
    "",
    "It suits everyone.",
    "",
  ].join("\r\n"),
  "insight/own-keys.md": `---
title: A title of my own
status: active
# The office
code: 01234
visibility: public
---
# Freelancers leave at the company field

They have none to give.
`,
  "insight/people.md": `---
mentionedBy: ["agent:team-brain"]
startedAt: 2026-05-06T10:00:00.000Z
endedAt: 2026-05-06T10:18:00.000Z
status: active
visibility: public
---

# Freelancers leave at the company field

They have none to give.

## People

### Mentioned by

- agent:team-brain
`,
};
/**
 * Files the upgrade leaves as they are: one that said it already, where the
 * release before stored no such line, and one whose header takes no line. The
 * second is written with it first, for its entry to be public.
 */
const inBraces = (fields: string): string =>
  `---\n{ title: Fair, start: "2030-05-07T14:00:00+02:00"${fields} }\n---\nBring something warm.\n`;
const SAYS_IT = `---
title: "Harbor walk"
# Anyone may come.
visibility: public
start: 2030-05-07T14:00:00+02:00
---

Bring something warm.`;
const asWritten: Record<string, { first: string; before: string }> = {
  "event/says-it.md": { first: SAYS_IT, before: SAYS_IT },
  "event/in-braces.md": {
    first: inBraces(", visibility: public"),
    before: inBraces(""),
  },
};
const paths = Object.keys(upgraded);
const everyPath = [...paths, ...Object.keys(asWritten)];
const before = Object.fromEntries([
  ...Object.entries(upgraded).map(([path, text]) => [
    path,
    text.replace(LINE, ""),
  ]),
  ...Object.entries(asWritten).map(([path, file]) => [path, file.before]),
]);

const SYNC = { autoSync: true, initialSync: true, seedContent: false };
const brainYaml = `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core]
add: [calendar, conversation-memory]
remove: [auth-service, email, notifications, studio, dashboard, admin, mcp, a2a]
plugins:
  directory-sync: ${JSON.stringify(SYNC)}
`;

interface Row {
  content: string;
  visibility: string;
  created: number;
  updated: number;
  metadata: string;
}

const entityEvent = z.object({
  entityType: z.string(),
  entityId: z.string(),
});

const syncStatus = z.object({
  issues: z.array(z.object({ path: z.string(), message: z.string() })),
});

/** What one start leaves, and the messages it sent. */
interface Started {
  files: Record<string, string>;
  rows: Record<string, Row>;
  sent: { type: string; payload: unknown }[];
  /** What the Sync page lists for the owner to look at. */
  issues: { path: string; message: string }[];
}

let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App | undefined;
let atUpgrade: Started;
let nextStart: Started;

const inContent = (path: string): string =>
  join(directory.dir, "content", path);

async function writeFiles(files: Record<string, string>): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([path, text]) => {
      await mkdir(dirname(inContent(path)), { recursive: true });
      await writeFile(inContent(path), text);
    }),
  );
}

async function filesNow(): Promise<Record<string, string>> {
  return Object.fromEntries(
    await Promise.all(
      everyPath.map(
        async (path) =>
          [path, await readFile(inContent(path), "utf8")] as const,
      ),
    ),
  );
}

const keyOf = (path: string): [string, string] => {
  const [entityType = "", file = ""] = path.split("/");
  return [entityType, file.replace(/\.md$/u, "")];
};

async function withDatabase<T>(
  name: "entities" | "embeddings" | "runtime-state",
  work: (db: ReturnType<typeof createClient>) => Promise<T>,
): Promise<T> {
  const db = createClient({ url: `file:${directory.dir}/${name}.db` });
  try {
    return await work(db);
  } finally {
    db.close();
  }
}

async function rowsNow(): Promise<Record<string, Row>> {
  return withDatabase("entities", async (db) =>
    Object.fromEntries(
      await Promise.all(
        everyPath.map(async (path) => {
          const { rows } = await db.execute({
            sql: "SELECT content, visibility, created, updated, metadata FROM entities WHERE entityType = ? AND id = ?",
            args: keyOf(path),
          });
          const row = rows[0];
          if (!row) throw new Error(`No entry for ${path}`);
          return [
            path,
            {
              content: String(row["content"]),
              visibility: String(row["visibility"]),
              created: Number(row["created"]),
              updated: Number(row["updated"]),
              metadata: String(row["metadata"]),
            },
          ] as const;
        }),
      ),
    ),
  );
}

/** Start the brain, let its startup content settle and be written, and stop it. */
async function started(): Promise<Started> {
  const models = new MockLoadTracker();
  app = createFullPresetApp(directory.dir, brainYaml, undefined, {
    aiService: new MockLoadAIService(models, { delayMs: 0 }),
    embeddingService: new MockLoadEmbeddingService(models, {
      delayMs: 0,
      dimensions: 1536,
    }),
  });
  const shell: Shell = app.getShell();
  const bus = shell.getMessageBus();
  const send = spyOn(bus, "send");
  await app.initialize(undefined, { migrationsCompleted: true });
  const service = shell.getEntityService();
  await waitUntil(
    async () =>
      send.mock.calls.some(
        ([{ type }]) => type === SYSTEM_CHANNELS.startupContentSettled,
      ) && !(await service.hasPendingEntityExports()),
    "the startup content to settle and its files to be written",
    { timeoutMs: 30_000, intervalMs: 50 },
  );
  await shell
    .getJobQueueService()
    .waitForIdle({ quietMs: 200, timeoutMs: 30_000 });
  const sent = send.mock.calls.map(([{ type, payload }]) => ({
    type,
    payload,
  }));
  await app.stop();
  app = undefined;
  return {
    files: await filesNow(),
    rows: await rowsNow(),
    sent,
    issues: await issuesNow(),
  };
}

async function issuesNow(): Promise<Started["issues"]> {
  return withDatabase("runtime-state", async (db) => {
    const { rows } = await db.execute(
      "SELECT value FROM runtime_state_records WHERE namespace = 'directory-sync.operation-status'",
    );
    return rows.flatMap(
      ({ value }) => syncStatus.parse(JSON.parse(String(value))).issues,
    );
  });
}

/**
 * The entries as the release before left them, last written long ago: the
 * stored documents and their embeddings, their files, and the version the
 * two last agreed on.
 */
async function leftByTheReleaseBefore(): Promise<Record<string, Row>> {
  const contents = Object.entries(await rowsNow()).map(
    ([path, { content }]) =>
      [path, updateFrontmatterField(content, "visibility", undefined)] as const,
  );
  await withDatabase("entities", (db) =>
    db.batch(
      contents.map(([path, content]) => ({
        sql: "UPDATE entities SET content = ?, contentHash = ?, created = ?, updated = ? WHERE entityType = ? AND id = ?",
        args: [
          content,
          computeContentHash(content),
          LAST_WRITTEN,
          LAST_WRITTEN,
          ...keyOf(path),
        ],
      })),
    ),
  );
  await withDatabase("embeddings", (db) =>
    db.batch(
      contents.map(([path, content]) => ({
        sql: "UPDATE embeddings SET content_hash = ? WHERE entity_type = ? AND entity_id = ?",
        args: [computeContentHash(content), ...keyOf(path)],
      })),
    ),
  );
  await withDatabase("runtime-state", (db) =>
    db.batch(
      contents.map(([path, content]) => ({
        sql: "UPDATE runtime_state_records SET value = ? WHERE namespace = 'directory-sync.base' AND key = ?",
        args: [
          JSON.stringify({
            hash: computeContentHash(content),
            fileBytes: computeContentHash(before[path] ?? ""),
          }),
          keyOf(path).join(":"),
        ],
      })),
    ),
  );
  await writeFiles(before);
  return rowsNow();
}

let old: Record<string, Row>;

beforeAll(async () => {
  directory = await createTestDirectory();
  await createFullPresetApp(directory.dir, brainYaml).migrate();
  await writeFiles(upgraded);
  await writeFiles(
    Object.fromEntries(
      Object.entries(asWritten).map(([path, { first }]) => [path, first]),
    ),
  );
  await started();
  old = await leftByTheReleaseBefore();
  atUpgrade = await started();
  nextStart = await started();
}, 120_000);

afterAll(async () => {
  await app?.stop();
  await directory.cleanup();
});

describe("the first start after the upgrade", () => {
  test.each(paths)("adds one line to %s and changes no other byte", (path) => {
    expect(before[path]).not.toBe(upgraded[path]);
    expect(atUpgrade.files[path]).toBe(upgraded[path]);
  });

  test.each(Object.keys(asWritten))(
    "leaves %s as its author wrote it",
    (path) => {
      expect(atUpgrade.files[path]).toBe(before[path]);
    },
  );

  test("lists the file that could not take the line, and no other", () => {
    expect(
      atUpgrade.issues.flatMap(({ path, message }) =>
        message.includes("The entry stays public") ? [path] : [],
      ),
    ).toEqual(["event/in-braces.md"]);
  });

  test.each(everyPath)("stores that line for %s and nothing else", (path) => {
    const [was, is] = [old[path], atUpgrade.rows[path]];
    expect(was?.content).not.toMatch(LINE);
    expect(is?.content).toMatch(LINE);
    expect(is && { ...is, content: is.content.replace(LINE, "") }).toEqual(was);
    expect(is).toMatchObject({ visibility: "public", updated: LAST_WRITTEN });
  });

  test("tells nobody that an entry changed", () => {
    const types = new Set(paths.map((path) => keyOf(path)[0]));
    const changes = atUpgrade.sent.flatMap(({ type, payload }) => {
      const event = entityEvent.safeParse(payload);
      return event.success && types.has(event.data.entityType)
        ? [`${type} ${event.data.entityType}/${event.data.entityId}`]
        : [];
    });
    expect(changes).toEqual([]);
    // What keeps a hash of an entry is told its new one; no other message is
    // sent that a start with nothing to do does not send.
    const ordinary = new Set(nextStart.sent.map(({ type }) => type));
    expect([
      ...new Set(
        atUpgrade.sent
          .map(({ type }) => type)
          .filter((type) => !ordinary.has(type)),
      ),
    ]).toEqual([entitiesRestatedChannel.name]);
  });
});

test("the start after that changes nothing", () => {
  expect(nextStart.files).toEqual(atUpgrade.files);
  expect(nextStart.rows).toEqual(atUpgrade.rows);
});

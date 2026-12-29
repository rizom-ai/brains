import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import {
  openBrain,
  PASSWORD,
  USERNAME,
  type TestBrain,
} from "@brains/vault-sync/test";
import type { HttpResponse } from "@brains/vault-sync";
import { runVault } from "../src/commands/vault";
import { jsonVaultIo, linesOf } from "../src/lib/vault-json";

let brain: TestBrain;
let home: string;
let folder: string;

beforeEach(async () => {
  brain = await openBrain();
  home = mkdtempSync(join(tmpdir(), "brain-vault-json-"));
  folder = join(home, "notes");
});
afterEach(async () => {
  await brain.close();
  rmSync(home, { recursive: true, force: true });
});

/** An editor on the other end: lines it sends, and events it was sent. */
function editor(): {
  send(command: Record<string, unknown>): void;
  close(): void;
  events: Record<string, unknown>[];
  input: AsyncIterable<string>;
} {
  const waiting: string[] = [];
  let wake: (() => void) | undefined;
  let closed = false;
  const events: Record<string, unknown>[] = [];
  /** The editor's lines as it sends them, until it closes. */
  async function* input(): AsyncIterable<string> {
    const line = waiting.shift();
    if (line !== undefined) {
      yield line;
    } else {
      if (closed) return;
      await new Promise<void>((resolveWake) => {
        wake = resolveWake;
      });
    }
    yield* input();
  }
  return {
    send: (command): void => {
      waiting.push(JSON.stringify(command));
      wake?.();
    },
    close: (): void => {
      closed = true;
      wake?.();
    },
    events,
    input: input(),
  };
}

async function until(
  holds: () => boolean | Promise<boolean>,
  ms = 10_000,
): Promise<void> {
  const deadline = Date.now() + ms;
  const tick = async (): Promise<void> => {
    if ((await holds()) || Date.now() > deadline) return;
    await Bun.sleep(50);
    return tick();
  };
  await tick();
}

const ofType = (
  events: Record<string, unknown>[],
  type: string,
): Record<string, unknown>[] =>
  events.filter((event) => event["type"] === type);

describe("brain vault --json, as an editor runs it", () => {
  it("plans and asks the first sync as data, follows, and stops when the editor goes", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const other = editor();
    const stop = new AbortController();
    const io = jsonVaultIo(
      other.input,
      (line) => other.events.push(eventOf(line)),
      () => stop.abort(),
    );
    const running = runVault(
      folder,
      { address: "https://brain.example", once: false },
      {
        fetch: (request) => brain.fetch(request),
        io,
        env: { BRAIN_VAULT_USERNAME: USERNAME, BRAIN_VAULT_PASSWORD: PASSWORD },
        credentialsFile: join(home, "credentials.json"),
        signal: stop.signal,
      },
    );

    await until(() => ofType(other.events, "ask").length > 0);
    const [plan] = ofType(other.events, "plan");
    expect(plan?.["download"]).toEqual(["tea.md"]);
    const [ask] = ofType(other.events, "ask");
    other.send({ type: "answer", id: ask?.["id"], yes: true });
    await until(() => existsSync(join(folder, "tea.md")));
    await until(() =>
      other.events.some(
        (event) => event["type"] === "state" && event["state"] === "in-step",
      ),
    );

    // Saved in the editor: sent at once, not after the pause for typing.
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nThree minutes.\n");
    const saved = Date.now();
    other.send({ type: "saved", path: "tea.md" });
    await until(async () =>
      ((await brain.get("note", "tea"))?.content ?? "").includes(
        "Three minutes.",
      ),
    );
    expect(Date.now() - saved).toBeLessThan(2_000);

    // Held unsaved in the editor: the brain's change waits.
    other.send({ type: "unsaved", paths: ["tea.md"] });
    await Bun.sleep(100);
    await brain.write("note", "tea", "# Tea\n\nFrom the brain.\n");
    await Bun.sleep(1_500);
    expect(readFileSync(join(folder, "tea.md"), "utf8")).not.toContain(
      "From the brain.",
    );
    other.send({ type: "unsaved", paths: [] });
    other.send({ type: "sync" });
    await until(() =>
      readFileSync(join(folder, "tea.md"), "utf8").includes("From the brain."),
    );
    expect(
      ofType(other.events, "report").some((report) =>
        z.array(z.string()).parse(report["downloaded"]).includes("tea.md"),
      ),
    ).toBe(true);

    other.close();
    const result = await running;

    expect(result.success).toBe(true);
    expect(
      other.events.some(
        (event) => event["type"] === "state" && event["state"] === "stopped",
      ),
    ).toBe(true);
    expect(
      ofType(other.events, "message").map((event) => event["text"]),
    ).not.toContain("Downloaded (1):");
  }, 40_000);

  it("refuses a line that is no command, and goes on", async () => {
    const other = editor();
    const io = jsonVaultIo(
      other.input,
      (line) => other.events.push(eventOf(line)),
      () => undefined,
    );
    io.listen?.({
      unsaved: () => undefined,
      saved: () => undefined,
      sync: () => undefined,
      conflicts: () => undefined,
      settle: () => undefined,
      related: () => undefined,
      search: () => undefined,
      brains: () => undefined,
      resolve: () => undefined,
      question: () => undefined,
      approval: () => undefined,
      publish: () => undefined,
      shapes: () => undefined,
      template: () => undefined,
      comments: () => undefined,
      comment: () => undefined,
    });

    other.send({ type: "dance" });
    const asked = io.confirm("Make the first sync?");
    await until(() => ofType(other.events, "ask").length > 0);
    other.send({
      type: "answer",
      id: ofType(other.events, "ask")[0]?.["id"],
      yes: true,
    });

    expect(await asked).toBe(true);
    expect(ofType(other.events, "refused")).toHaveLength(1);
    other.close();
  });
});

/** brain vault --json for the folder, an editor on the other end. */
function jsonRun(
  other: ReturnType<typeof editor>,
  fetch: (
    request: Parameters<TestBrain["fetch"]>[0],
  ) => ReturnType<TestBrain["fetch"]> = (request) => brain.fetch(request),
): { running: ReturnType<typeof runVault>; stop: AbortController } {
  const stop = new AbortController();
  const io = jsonVaultIo(
    other.input,
    (line) => other.events.push(eventOf(line)),
    () => stop.abort(),
  );
  const running = runVault(
    folder,
    { address: "https://brain.example", once: false, yes: true },
    {
      fetch,
      io,
      env: { BRAIN_VAULT_USERNAME: USERNAME, BRAIN_VAULT_PASSWORD: PASSWORD },
      credentialsFile: join(home, "credentials.json"),
      signal: stop.signal,
    },
  );
  return { running, stop };
}

const states = (events: Record<string, unknown>[]): unknown[] =>
  ofType(events, "state").map((event) => event["state"]);

describe("brain vault --json, through trouble", () => {
  it("leaves a file the editor holds unsaved alone from the first sync of a run on", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const first = editor();
    const firstRun = jsonRun(first);
    await until(() => states(first.events).includes("in-step"));
    first.close();
    await firstRun.running;
    // Saved long ago: only the editor's word keeps it from being written.
    const longAgo = new Date(Date.now() - 60_000);
    utimesSync(join(folder, "tea.md"), longAgo, longAgo);
    await brain.write("note", "tea", "# Tea\n\nFrom the brain.\n");

    const other = editor();
    other.send({ type: "unsaved", paths: ["tea.md"] });
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));
    other.close();
    await running;

    expect(readFileSync(join(folder, "tea.md"), "utf8")).not.toContain(
      "From the brain.",
    );
  }, 30_000);

  it("sends up a file saved while the first sync of a run waits for an answer", async () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    for (const id of ids) await brain.write("note", id, `# ${id}\n`);
    await brain.write("note", "tea", "# Tea\n");
    const first = editor();
    const firstRun = jsonRun(first);
    await until(() => states(first.events).includes("in-step"));
    first.close();
    await firstRun.running;
    for (const id of ids) rmSync(join(folder, `${id}.md`));

    const other = editor();
    const { running } = jsonRun(other);
    await until(() => ofType(other.events, "ask").length > 0);
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nSaved meanwhile.\n");
    other.send({ type: "saved", path: "tea.md" });
    await Bun.sleep(200);
    other.send({
      type: "answer",
      id: ofType(other.events, "ask")[0]?.["id"],
      yes: false,
    });
    await until(async () =>
      ((await brain.get("note", "tea"))?.content ?? "").includes(
        "Saved meanwhile.",
      ),
    );
    other.close();
    await running;

    expect((await brain.get("note", "tea"))?.content).toContain(
      "Saved meanwhile.",
    );
  }, 40_000);

  it("stops while the first sync's question is open, when told to", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const other = editor();
    const stop = new AbortController();
    const io = jsonVaultIo(
      other.input,
      (line) => other.events.push(eventOf(line)),
      () => stop.abort(),
    );
    const running = runVault(
      folder,
      { address: "https://brain.example", once: false },
      {
        fetch: (request) => brain.fetch(request),
        io,
        env: { BRAIN_VAULT_USERNAME: USERNAME, BRAIN_VAULT_PASSWORD: PASSWORD },
        credentialsFile: join(home, "credentials.json"),
        signal: stop.signal,
      },
    );
    await until(() => ofType(other.events, "ask").length > 0);

    other.send({ type: "stop" });
    const result = await running;
    other.close();

    expect(result.exitCode).not.toBe(1);
    expect(existsSync(join(folder, "tea.md"))).toBe(false);
  }, 30_000);

  it("says it is retrying when a sync failed, and in step once one works", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const other = editor();
    let failing = false;
    const { running } = jsonRun(other, async (request) => {
      if (
        failing &&
        request.method === "PROPFIND" &&
        !request.url.endsWith("/dav/")
      ) {
        return { status: 500, headers: {}, body: new Uint8Array() };
      }
      return brain.fetch(request);
    });
    await until(() => states(other.events).includes("in-step"));

    failing = true;
    other.send({ type: "sync" });
    await until(() => states(other.events).includes("retrying"));
    failing = false;
    const before = other.events.length;
    other.send({ type: "sync" });
    await until(() => states(other.events.slice(before)).includes("in-step"));
    other.close();
    await running;

    expect(states(other.events)).toContain("retrying");
    expect(states(other.events.slice(before))).toContain("in-step");
  }, 30_000);

  it("stays retrying, whatever else works, until everything was compared", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const other = editor();
    let failing = false;
    const { running } = jsonRun(other, async (request) =>
      failing && request.method === "PROPFIND" && !request.url.endsWith("/dav/")
        ? { status: 500, headers: {}, body: new Uint8Array() }
        : brain.fetch(request),
    );
    await until(() => states(other.events).includes("in-step"));
    failing = true;
    other.send({ type: "sync" });
    await until(() => states(other.events).includes("retrying"));

    // Neither the conflicts asked for nor one file sent is that compare.
    const before = other.events.length;
    other.send({ type: "conflicts", id: 7 });
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nThree minutes.\n");
    other.send({ type: "saved", path: "tea.md" });
    await until(async () =>
      ((await brain.get("note", "tea"))?.content ?? "").includes(
        "Three minutes.",
      ),
    );
    await until(() => ofType(other.events.slice(before), "report").length > 0);
    await until(() => states(other.events).at(-1) !== "syncing");
    const meanwhile = states(other.events.slice(before));

    failing = false;
    other.send({ type: "sync" });
    await until(() => states(other.events).at(-1) === "in-step");
    const after = states(other.events).at(-1);
    other.close();
    await running;

    expect(meanwhile).not.toContain("in-step");
    expect(meanwhile.at(-1)).toBe("retrying");
    expect(after).toBe("in-step");
  }, 30_000);
});

describe("brain vault --json and conflicts", () => {
  /** A run with one conflict on tea.md waiting: yours in the copy, the brain's in the file. */
  async function withConflict(): Promise<{
    other: ReturnType<typeof editor>;
    running: ReturnType<typeof runVault>;
    conflict: { path: string; copy: string; seen?: string | undefined };
  }> {
    await brain.write("note", "tea", "# Tea\n");
    const first = editor();
    const firstRun = jsonRun(first);
    await until(() => states(first.events).includes("in-step"));
    first.close();
    await firstRun.running;
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nMine.\n");
    const longAgo = new Date(Date.now() - 60_000);
    utimesSync(join(folder, "tea.md"), longAgo, longAgo);
    await brain.write("note", "tea", "# Tea\n\nThe brain's.\n");
    const other = editor();
    const { running } = jsonRun(other);
    const waiting = (): unknown[] =>
      ofType(other.events, "conflicts").flatMap((event) =>
        z.array(z.unknown()).parse(event["conflicts"]),
      );
    await until(() => waiting().length > 0);
    const [conflict] = z
      .array(
        z.object({
          path: z.string(),
          copy: z.string(),
          seen: z.string().optional(),
        }),
      )
      .parse(waiting());
    if (!conflict) throw new Error("No conflict was told");
    return { other, running, conflict };
  }

  it("replaces nothing when the file changed since the conflict was shown", async () => {
    const { other, running, conflict } = await withConflict();
    expect(conflict.seen).toBeString();
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nMerged by hand.\n");

    other.send({
      type: "settle",
      copy: conflict.copy,
      keep: "mine",
      seen: conflict.seen,
    });
    await until(() => ofType(other.events, "settled").length > 0);
    other.close();
    await running;

    expect(ofType(other.events, "settled")[0]).toMatchObject({
      done: false,
      reason: "changed",
    });
    expect(readFileSync(join(folder, "tea.md"), "utf8")).toContain(
      "Merged by hand.",
    );
  }, 40_000);

  it("does not put your version into a file the editor holds unsaved", async () => {
    const { other, running, conflict } = await withConflict();
    other.send({ type: "unsaved", paths: ["tea.md"] });

    other.send({
      type: "settle",
      copy: conflict.copy,
      keep: "mine",
      seen: conflict.seen,
    });
    await until(() => ofType(other.events, "settled").length > 0);
    other.close();
    await running;

    expect(ofType(other.events, "settled")[0]).toMatchObject({
      done: false,
      reason: "unsaved",
    });
    expect(readFileSync(join(folder, "tea.md"), "utf8")).toContain(
      "The brain's.",
    );
  }, 40_000);

  it("answers a settle of a conflict that no longer waits", async () => {
    const { other, running } = await withConflict();

    other.send({ type: "settle", copy: "Conflicts/none.md", keep: "brain" });
    await until(() => ofType(other.events, "settled").length > 0);
    other.close();
    await running;

    expect(ofType(other.events, "settled")[0]).toMatchObject({
      done: false,
      reason: "gone",
    });
  }, 40_000);

  it("tells the conflicts waiting, and settles one with the editor's choice", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const first = editor();
    const firstRun = jsonRun(first);
    await until(() => states(first.events).includes("in-step"));
    first.close();
    await firstRun.running;
    // Changed in both places while nothing ran.
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nMine.\n");
    const longAgo = new Date(Date.now() - 60_000);
    utimesSync(join(folder, "tea.md"), longAgo, longAgo);
    await brain.write("note", "tea", "# Tea\n\nThe brain's.\n");

    const other = editor();
    const { running } = jsonRun(other);
    await until(() =>
      ofType(other.events, "conflicts").some(
        (event) => z.array(z.unknown()).parse(event["conflicts"]).length > 0,
      ),
    );
    const told = ofType(other.events, "conflicts").find(
      (event) => z.array(z.unknown()).parse(event["conflicts"]).length > 0,
    );
    const [conflict] = z
      .array(
        z.object({ path: z.string(), copy: z.string(), flavor: z.string() }),
      )
      .parse(told?.["conflicts"]);
    expect(conflict?.path).toBe("tea.md");
    expect(readFileSync(join(folder, "tea.md"), "utf8")).toContain(
      "The brain's.",
    );

    other.send({ type: "settle", copy: conflict?.copy, keep: "mine" });
    await until(() => ofType(other.events, "settled").length > 0);
    await until(async () =>
      ((await brain.get("note", "tea"))?.content ?? "").includes("Mine."),
    );
    const before = other.events.length;
    other.send({ type: "conflicts" });
    await until(
      () => ofType(other.events.slice(before), "conflicts").length > 0,
    );
    other.close();
    await running;

    expect(ofType(other.events, "settled")[0]).toMatchObject({
      path: "tea.md",
      keep: "mine",
      done: true,
    });
    expect(readFileSync(join(folder, "tea.md"), "utf8")).toContain("Mine.");
    expect(existsSync(join(folder, conflict?.copy ?? ""))).toBe(false);
    expect(
      ofType(other.events.slice(before), "conflicts")[0]?.["conflicts"],
    ).toEqual([]);
  }, 40_000);
});

describe("brain vault --json and what the brain relates to a file", () => {
  it("answers by id what the brain relates to a file, or why it cannot", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "related", id: 7, path: "tea.md", limit: 5 });
    other.send({ type: "related", id: 8, path: "only-here.md" });
    await until(() => ofType(other.events, "related").length === 2);

    const answers = ofType(other.events, "related");
    // The test brain keeps no index of meaning: it has nothing to tell by.
    expect(answers).toContainEqual({
      type: "related",
      id: 7,
      status: "no-index",
    });
    expect(answers).toContainEqual({
      type: "related",
      id: 8,
      status: "not-in-brain",
    });
    other.close();
    await running;
  });

  it("asks the brains it is connected with what they hold near a file, when asked", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "related", id: 9, path: "tea.md", brains: "all" });
    await until(() => ofType(other.events, "related").length === 1);

    // This brain is connected with none, so none is asked.
    expect(ofType(other.events, "related")[0]).toEqual({
      type: "related",
      id: 9,
      status: "no-index",
      others: [],
      notAnswering: [],
      busy: [],
    });
    other.close();
    await running;
  });

  it("answers what the brain relates even before following starts", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const first = editor();
    const firstRun = jsonRun(first);
    await until(() => states(first.events).includes("in-step"));
    first.close();
    await firstRun.running;

    const other = editor();
    // Sent before the run has synced anything.
    other.send({ type: "related", id: 1, path: "tea.md" });
    const { running } = jsonRun(other);
    await until(() => ofType(other.events, "related").length === 1);

    expect(ofType(other.events, "related")[0]).toEqual({
      type: "related",
      id: 1,
      status: "no-index",
    });
    other.close();
    await running;
  });
});

describe("brain vault --json and asking the brain", () => {
  const turn = {
    conversation: "ask-1",
    text: "You steep it.",
    sources: [{ title: "Tea", path: "tea.md", excerpt: "Steep it." }],
    confirmations: [{ id: "a1", summary: "Create a link?" }],
  };

  /** The brain's ask calls answered with the turn above; what they sent, kept. */
  function answeringAsk(): {
    fetch: Parameters<typeof jsonRun>[1];
    bodies: unknown[];
    urls: string[];
  } {
    const bodies: unknown[] = [];
    const urls: string[] = [];
    return {
      bodies,
      urls,
      fetch: async (request): Promise<HttpResponse> => {
        if (!request.url.includes("/.brain/ask")) return brain.fetch(request);
        urls.push(request.url);
        bodies.push(JSON.parse(new TextDecoder().decode(request.body)));
        return {
          status: 200,
          headers: {},
          body: new TextEncoder().encode(JSON.stringify(turn)),
        };
      },
    };
  }

  it("asks the brain a question by id, about a note, and replies with its turn", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const asking = answeringAsk();
    const other = editor();
    const { running } = jsonRun(other, asking.fetch);
    await until(() => states(other.events).includes("in-step"));

    other.send({
      type: "question",
      id: 3,
      question: "What about tea?",
      path: "tea.md",
    });
    await until(() => ofType(other.events, "reply").length === 1);

    expect(ofType(other.events, "reply")[0]).toEqual({
      type: "reply",
      id: 3,
      status: "ok",
      turn,
    });
    expect(asking.bodies[0]).toEqual({
      question: "What about tea?",
      path: "tea.md",
    });
    other.close();
    await running;
  });

  it("says yes or no to a change the brain waits to make, by id", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const asking = answeringAsk();
    const other = editor();
    const { running } = jsonRun(other, asking.fetch);
    await until(() => states(other.events).includes("in-step"));

    other.send({
      type: "approval",
      id: 4,
      conversation: "ask-1",
      approval: "a1",
      confirmed: true,
    });
    await until(() => ofType(other.events, "reply").length === 1);

    expect(ofType(other.events, "reply")[0]).toEqual({
      type: "reply",
      id: 4,
      status: "ok",
      turn,
    });
    expect(asking.urls).toHaveLength(1);
    other.close();
    await running;
  });
});

describe("brain vault --json and publishing", () => {
  /** The brain's publish call answered with this; the paths asked, kept. */
  function answeringPublish(
    status: number,
    body: unknown,
  ): {
    fetch: Parameters<typeof jsonRun>[1];
    asked: unknown[];
  } {
    const asked: unknown[] = [];
    return {
      asked,
      fetch: async (request): Promise<HttpResponse> => {
        if (!request.url.includes("/.brain/publish")) {
          return brain.fetch(request);
        }
        asked.push(JSON.parse(new TextDecoder().decode(request.body)));
        return {
          status,
          headers: {},
          body: new TextEncoder().encode(
            typeof body === "string" ? body : JSON.stringify(body),
          ),
        };
      },
    };
  }

  it("publishes the entry a file is, by id, and says where", async () => {
    await brain.write("note", "brewing", "# Brewing\n");
    const publishing = answeringPublish(200, {
      published: true,
      url: "https://brain.example/posts/brewing",
    });
    const other = editor();
    const { running } = jsonRun(other, publishing.fetch);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "publish", id: 5, path: "brewing.md" });
    await until(() => ofType(other.events, "published").length === 1);

    expect(ofType(other.events, "published")[0]).toEqual({
      type: "published",
      id: 5,
      status: "published",
      url: "https://brain.example/posts/brewing",
    });
    expect(publishing.asked).toEqual([{ path: "brewing.md" }]);
    other.close();
    await running;
  });

  it("passes on the brain's reason for not publishing", async () => {
    await brain.write("note", "brewing", "# Brewing\n");
    const publishing = answeringPublish(422, "It has no cover image yet.");
    const other = editor();
    const { running } = jsonRun(other, publishing.fetch);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "publish", id: 6, path: "brewing.md" });
    await until(() => ofType(other.events, "published").length === 1);

    expect(ofType(other.events, "published")[0]).toEqual({
      type: "published",
      id: 6,
      status: "refused",
      reason: "It has no cover image yet.",
    });
    other.close();
    await running;
  });

  it("publishes nothing of a file the editor holds unsaved", async () => {
    await brain.write("note", "brewing", "# Brewing\n");
    const publishing = answeringPublish(200, { published: true });
    const other = editor();
    const { running } = jsonRun(other, publishing.fetch);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "unsaved", paths: ["brewing.md"] });
    other.send({ type: "publish", id: 7, path: "brewing.md" });
    await until(() => ofType(other.events, "published").length === 1);

    expect(ofType(other.events, "published")[0]).toMatchObject({
      type: "published",
      id: 7,
      status: "unsent",
    });
    expect(publishing.asked).toEqual([]);
    other.close();
    await running;
  });
});

describe("brain vault --json and new entries", () => {
  const shapes = {
    shapes: [
      {
        entityType: "post",
        singleton: false,
        bodyTemplate: "",
        fields: [
          { name: "title", type: "string", required: true },
          {
            name: "status",
            type: "enum",
            required: true,
            enumValues: ["draft", "published"],
          },
        ],
      },
      { entityType: "profile", singleton: true, bodyTemplate: "", fields: [] },
    ],
  };
  const answeringShapes: Parameters<typeof jsonRun>[1] = async (request) =>
    request.url.includes("/.brain/vault-shapes.json")
      ? {
          status: 200,
          headers: {},
          body: new TextEncoder().encode(JSON.stringify(shapes)),
        }
      : brain.fetch(request);

  it("lists the types an entry can be made of, and fills one's template", async () => {
    const other = editor();
    const { running } = jsonRun(other, answeringShapes);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "shapes", id: 1 });
    other.send({
      type: "template",
      id: 2,
      entityType: "post",
      title: "On brewing",
      date: "2026-12-06",
    });
    other.send({
      type: "template",
      id: 4,
      entityType: "post",
      title: "Café crème",
      date: "2026-12-06",
    });
    other.send({ type: "template", id: 3, entityType: "profile", title: "x" });
    await until(
      () =>
        ofType(other.events, "shapes").length === 1 &&
        ofType(other.events, "template").length === 3,
    );

    expect(ofType(other.events, "shapes")[0]).toEqual({
      type: "shapes",
      id: 1,
      status: "ok",
      types: ["post"],
    });
    expect(ofType(other.events, "template")).toContainEqual({
      type: "template",
      id: 2,
      status: "ok",
      content:
        '---\ntitle: "On brewing"\nstatus: draft\n---\n\n<!-- Write your content here -->\n',
      entryId: "on-brewing",
    });
    expect(ofType(other.events, "template")).toContainEqual({
      type: "template",
      id: 3,
      status: "singleton",
    });
    // The id the brain makes of a title, accents and all.
    expect(
      ofType(other.events, "template").find((event) => event["id"] === 4)?.[
        "entryId"
      ],
    ).toBe("cafe-creme");
    other.close();
    await running;
  });
});

describe("brain vault --json and searching the brain", () => {
  it("searches the brain by id, and answers each entry found as a file", async () => {
    await brain.write("note", "tea", "# Tea\n\nSteep green tea.\n");
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "search", id: 9, query: "green tea", limit: 5 });
    await until(() => ofType(other.events, "found").length === 1);

    const found = ofType(other.events, "found")[0];
    expect(found).toMatchObject({ type: "found", id: 9, status: "ok" });
    expect(
      z
        .array(z.object({ path: z.string(), inVault: z.boolean() }))
        .parse(found?.["entries"]),
    ).toContainEqual(
      expect.objectContaining({ path: "tea.md", inVault: true }),
    );
    other.close();
    await running;
  });

  it("searches the brains it is connected with too, when asked", async () => {
    await brain.write("note", "tea", "# Tea\n\nSteep green tea.\n");
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "search", id: 10, query: "green tea", brains: "all" });
    await until(() => ofType(other.events, "found").length === 1);

    // This brain is connected with none, so none is asked.
    expect(ofType(other.events, "found")[0]).toMatchObject({
      type: "found",
      id: 10,
      status: "ok",
      others: [],
      notAnswering: [],
      busy: [],
    });
    other.close();
    await running;
  });
});

describe("brain vault --json and linking to other brains' entries", () => {
  it("tells the brains a note may link to, by id", async () => {
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "brains", id: 11 });
    await until(() => ofType(other.events, "brains").length === 1);

    // This brain is connected with none.
    expect(ofType(other.events, "brains")[0]).toEqual({
      type: "brains",
      id: 11,
      status: "ok",
      brains: [],
    });
    other.close();
    await running;
  });

  it("follows a link to another brain's entry, by id", async () => {
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "resolve", id: 12, address: "@yeehaa.io/post/tea" });
    await until(() => ofType(other.events, "resolved").length === 1);

    // No brain answers for this one.
    expect(ofType(other.events, "resolved")[0]).toEqual({
      type: "resolved",
      id: 12,
      status: "not-answering",
    });
    other.close();
    await running;
  });

  it("passes on that the editor can show an entry's text, and the text it is answered with", async () => {
    const other = editor();
    const asked: URL[] = [];
    const { running } = jsonRun(other, async (request) => {
      if (!request.url.includes("/.brain/resolve")) return brain.fetch(request);
      asked.push(new URL(request.url));
      return {
        status: 200,
        headers: { "content-type": "application/json" },
        body: new TextEncoder().encode(
          JSON.stringify({ status: "shared", title: "Tea", text: "Steep it." }),
        ),
      };
    });
    await until(() => states(other.events).includes("in-step"));

    other.send({
      type: "resolve",
      id: 13,
      address: "@yeehaa.io/post/tea",
      readable: true,
    });
    await until(() => ofType(other.events, "resolved").length === 1);

    expect(ofType(other.events, "resolved")[0]).toEqual({
      type: "resolved",
      id: 13,
      status: "shared",
      title: "Tea",
      text: "Steep it.",
    });
    expect(asked[0]?.searchParams.get("readable")).toBe("1");
    other.close();
    await running;
  });
});

describe("brain vault --json and comments on a note", () => {
  const TEA = "# Tea\n\ncafé — 茶 steeps for three minutes.\n";
  /** "three minutes" in the note, as Neovim counts: bytes of the line. */
  const selection = { line: 3, col: 25, endLine: 3, endCol: 38 };

  /** The answer to the request with this id, once it has come. */
  async function answerTo(
    other: ReturnType<typeof editor>,
    type: string,
    id: number,
  ): Promise<Record<string, unknown> | undefined> {
    const answered = (): Record<string, unknown> | undefined =>
      ofType(other.events, type).find((event) => event["id"] === id);
    await until(() => answered() !== undefined);
    return answered();
  }

  it("opens a thread on a selection, lists it where it is in the buffer, answers and resolves it", async () => {
    await brain.write("note", "tea", TEA);
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({
      type: "comment",
      id: 1,
      path: "tea.md",
      action: { act: "open", buffer: TEA, selection, text: "Long enough?" },
    });
    const opened = await answerTo(other, "commented", 1);
    const threadId = z
      .object({ thread: z.object({ id: z.string() }) })
      .parse(opened).thread.id;
    // Typed since, and not saved: found where it is in the buffer now.
    other.send({
      type: "comments",
      id: 2,
      path: "tea.md",
      buffer: `Above.\n${TEA}`,
    });
    const listed = await answerTo(other, "comments", 2);
    other.send({
      type: "comment",
      id: 3,
      path: "tea.md",
      action: { act: "answer", threadId, text: "For green tea, yes." },
    });
    await answerTo(other, "commented", 3);
    other.send({
      type: "comment",
      id: 4,
      path: "tea.md",
      action: { act: "resolve", threadId },
    });
    const resolved = await answerTo(other, "commented", 4);

    expect(opened).toMatchObject({
      type: "commented",
      id: 1,
      status: "ok",
      thread: {
        passage: { quote: "three minutes" },
        remarks: [{ name: "Writer", text: "Long enough?" }],
      },
    });
    expect(listed).toMatchObject({
      type: "comments",
      id: 2,
      status: "ok",
      threads: [
        {
          id: threadId,
          passage: { quote: "three minutes" },
          at: { line: 4, col: 25, endLine: 4, endCol: 38 },
        },
      ],
      proposals: [],
    });
    expect(resolved).toMatchObject({
      status: "ok",
      thread: {
        resolved: { name: "Writer" },
        remarks: [{ text: "Long enough?" }, { text: "For green tea, yes." }],
      },
    });
    other.close();
    await running;
  });

  it("attaches a thread to another selection, reopens it and removes it", async () => {
    await brain.write("note", "tea", TEA);
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));
    other.send({
      type: "comment",
      id: 1,
      path: "tea.md",
      action: { act: "open", buffer: TEA, selection, text: "Long enough?" },
    });
    const opened = await answerTo(other, "commented", 1);
    const threadId = z
      .object({ thread: z.object({ id: z.string() }) })
      .parse(opened).thread.id;

    other.send({
      type: "comment",
      id: 2,
      path: "tea.md",
      action: {
        act: "attach",
        threadId,
        buffer: TEA,
        selection: { line: 3, col: 6, endLine: 3, endCol: 13 },
      },
    });
    const attached = await answerTo(other, "commented", 2);
    other.send({
      type: "comment",
      id: 3,
      path: "tea.md",
      action: { act: "resolve", threadId },
    });
    const resolved = await answerTo(other, "commented", 3);
    other.send({
      type: "comment",
      id: 4,
      path: "tea.md",
      action: { act: "reopen", threadId },
    });
    const reopened = await answerTo(other, "commented", 4);
    other.send({
      type: "comment",
      id: 5,
      path: "tea.md",
      action: { act: "remove", threadId },
    });
    const removed = await answerTo(other, "commented", 5);
    other.send({ type: "comments", id: 6, path: "tea.md", buffer: TEA });

    expect(attached).toMatchObject({
      status: "ok",
      thread: { id: threadId, passage: { quote: "— 茶" } },
    });
    expect(resolved).toMatchObject({
      status: "ok",
      thread: { id: threadId, resolved: { name: "Writer" } },
    });
    expect(reopened).toMatchObject({ status: "ok", thread: { id: threadId } });
    expect(reopened?.["thread"]).not.toHaveProperty("resolved");
    expect(removed).toEqual({ type: "commented", id: 5, status: "ok" });
    expect(await answerTo(other, "comments", 6)).toEqual({
      type: "comments",
      id: 6,
      status: "ok",
      threads: [],
      proposals: [],
    });
    other.close();
    await running;
  });

  it("lists what the brain suggests where it is in the buffer, adds one to the comments and dismisses another", async () => {
    await brain.write("note", "tea", TEA);
    const said = {
      entityType: "note",
      entityId: "tea",
      remarks: [
        {
          by: "usr_colleague",
          name: "Colleague",
          at: "2026-12-24T13:40:00.000Z",
          text: "Three minutes makes it bitter.",
        },
      ],
      conversationId: "room-tea",
    };
    await brain.propose({
      ...said,
      quote: "three minutes",
      place: "Tea club",
      key: "room-tea:12",
    });
    await brain.propose({
      ...said,
      quote: "Tea",
      remarks: said.remarks.map((remark) => ({
        ...remark,
        at: "2026-12-24T13:50:00.000Z",
      })),
      key: "room-tea:13",
    });
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "comments", id: 1, path: "tea.md", buffer: TEA });
    const listed = await answerTo(other, "comments", 1);
    const [first, second] = z
      .object({ proposals: z.array(z.object({ id: z.string() })) })
      .parse(listed).proposals;
    other.send({
      type: "comment",
      id: 2,
      path: "tea.md",
      action: { act: "accept", threadId: first?.id },
    });
    const accepted = await answerTo(other, "commented", 2);
    other.send({
      type: "comment",
      id: 3,
      path: "tea.md",
      action: { act: "dismiss", threadId: second?.id },
    });
    const dismissed = await answerTo(other, "commented", 3);
    other.send({ type: "comments", id: 4, path: "tea.md", buffer: TEA });

    expect(listed).toMatchObject({
      status: "ok",
      threads: [],
      // As the brain gave them, not in the order of their passages.
      proposals: [
        {
          passage: { quote: "three minutes" },
          proposed: { place: "Tea club" },
          remarks: [{ name: "Colleague" }],
          at: { line: 3, col: 25, endLine: 3, endCol: 38 },
        },
        {
          passage: { quote: "Tea" },
          proposed: {},
          at: { line: 1, col: 2, endLine: 1, endCol: 5 },
        },
      ],
    });
    expect(accepted).toMatchObject({
      status: "ok",
      thread: { id: first?.id, passage: { quote: "three minutes" } },
    });
    expect(accepted?.["thread"]).not.toHaveProperty("proposed");
    expect(dismissed).toEqual({ type: "commented", id: 3, status: "ok" });
    expect(await answerTo(other, "comments", 4)).toMatchObject({
      status: "ok",
      threads: [{ id: first?.id }],
      proposals: [],
    });
    other.close();
    await running;
  });

  it("says why not: no words selected, a file the brain does not hold, the brain's own reason", async () => {
    await brain.write("note", "tea", TEA);
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));

    other.send({
      type: "comment",
      id: 1,
      path: "tea.md",
      action: {
        act: "open",
        buffer: TEA,
        selection: { line: 2, col: 0, endLine: 2, endCol: 0 },
        text: "Long enough?",
      },
    });
    other.send({
      type: "comments",
      id: 2,
      path: "only-here.md",
      buffer: "# Only here\n",
    });
    other.send({
      type: "comment",
      id: 3,
      path: "tea.md",
      action: { act: "resolve", threadId: "no-such-thread" },
    });

    expect(await answerTo(other, "commented", 1)).toEqual({
      type: "commented",
      id: 1,
      status: "no-passage",
      reason: "The passage holds no words",
    });
    expect(await answerTo(other, "comments", 2)).toEqual({
      type: "comments",
      id: 2,
      status: "not-in-brain",
    });
    expect(await answerTo(other, "commented", 3)).toMatchObject({
      status: "refused",
      reason: expect.stringMatching(/\S/),
    });
    other.close();
    await running;
  });

  it("says when the brain is from before it kept comments, signed out, or away", async () => {
    await brain.write("note", "tea", TEA);
    const answers: { status?: number }[] = [
      { status: 404 },
      { status: 401 },
      {},
    ];
    const other = editor();
    const { running } = jsonRun(other, async (request) => {
      if (!request.url.includes("/.brain/comments")) {
        return brain.fetch(request);
      }
      const { status } = answers.shift() ?? {};
      if (status === undefined) throw new Error("connect ECONNREFUSED");
      return { status, headers: {}, body: new TextEncoder().encode("No.") };
    });
    await until(() => states(other.events).includes("in-step"));

    other.send({ type: "comments", id: 1, path: "tea.md", buffer: TEA });
    const old = await answerTo(other, "comments", 1);
    other.send({
      type: "comment",
      id: 2,
      path: "tea.md",
      action: { act: "resolve", threadId: "t" },
    });
    const signedOut = await answerTo(other, "commented", 2);
    other.send({ type: "comments", id: 3, path: "tea.md", buffer: TEA });
    const away = await answerTo(other, "comments", 3);

    expect(old).toEqual({ type: "comments", id: 1, status: "old-brain" });
    expect(signedOut).toEqual({
      type: "commented",
      id: 2,
      status: "signed-out",
    });
    expect(away).toEqual({ type: "comments", id: 3, status: "offline" });
    other.close();
    await running;
  });

  it("tells the editor when the comments changed in the brain", async () => {
    await brain.write("note", "tea", TEA);
    const other = editor();
    const { running } = jsonRun(other);
    await until(() => states(other.events).includes("in-step"));
    // Watching the brain by now: what it is told of comes after this.
    await Bun.sleep(300);
    const before = ofType(other.events, "comments-changed").length;

    other.send({
      type: "comment",
      id: 1,
      path: "tea.md",
      action: { act: "open", buffer: TEA, selection, text: "Long enough?" },
    });
    await until(() => ofType(other.events, "comments-changed").length > before);

    expect(ofType(other.events, "comments-changed").at(-1)).toEqual({
      type: "comments-changed",
    });
    other.close();
    await running;
  });
});

describe("lines of a stream", () => {
  it("are whole lines, however the bytes arrive", async () => {
    async function* chunks(): AsyncIterable<Uint8Array> {
      const encode = (text: string): Uint8Array =>
        new TextEncoder().encode(text);
      yield encode('{"type":"sy');
      yield encode('nc"}\n{"type":"st');
      yield encode('op"}\n');
    }
    const lines: string[] = [];
    for await (const line of linesOf(chunks())) lines.push(line);

    expect(lines).toEqual(['{"type":"sync"}', '{"type":"stop"}']);
  });
});

/** A JSON line brain vault wrote: an object, whatever its fields. */
const eventOf = (line: string): Record<string, unknown> =>
  z.record(z.string(), z.unknown()).parse(JSON.parse(line));

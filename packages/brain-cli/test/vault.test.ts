import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  renameSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MIN_BRAIN_VERSION } from "@brains/vault-sync";
import {
  openBrain,
  PASSWORD,
  USERNAME,
  type TestBrain,
} from "@brains/vault-sync/test";
import { runVault } from "../src/commands/vault";
import type { VaultIo } from "../src/commands/vault-io";
import { defaultCredentialsFile } from "../src/lib/vault-credentials";
import { lockFolder } from "@brains/vault-sync/folder";

const ADDRESS = "https://brain.example";

let brain: TestBrain;
let home: string;
let folder: string;
let lines: string[];

beforeEach(async () => {
  brain = await openBrain();
  home = mkdtempSync(join(tmpdir(), "brain-vault-home-"));
  folder = join(home, "notes");
  lines = [];
});
afterEach(async () => {
  await brain.close();
  rmSync(home, { recursive: true, force: true });
});

const credentialsFile = (): string =>
  join(home, ".config", "rizom-brain", "credentials.json");

/** A terminal: what is printed is kept, and each question gets the next answer. */
function terminal(
  answers: boolean[] = [],
  login?: { username: string; password: string },
): VaultIo {
  return {
    interactive: true,
    out: (line) => lines.push(line),
    confirm: async () => answers.shift() ?? false,
    askLogin: async () => login,
  };
}

/** Not a terminal, as when an editor or a script runs it. */
const script: VaultIo = {
  interactive: false,
  out: (line) => lines.push(line),
  confirm: async () => false,
  askLogin: async () => undefined,
};

const loggedIn = {
  BRAIN_VAULT_USERNAME: USERNAME,
  BRAIN_VAULT_PASSWORD: PASSWORD,
};

function vault(
  options: {
    address?: string;
    once?: boolean;
    yes?: boolean;
    connect?: boolean;
  } = {},
  io: VaultIo = script,
  env: Record<string, string | undefined> = loggedIn,
): ReturnType<typeof runVault> {
  return runVault(
    folder,
    { once: true, ...options },
    {
      fetch: (request) => brain.fetch(request),
      io,
      env,
      credentialsFile: credentialsFile(),
    },
  );
}

const printed = (): string => lines.join("\n");

/** A save in the folder made a while ago, so it is no longer being typed in. */
function saved(path: string, content: string): void {
  writeFileSync(join(folder, path), content);
  const before = new Date(Date.now() - 60_000);
  utimesSync(join(folder, path), before, before);
}

describe("brain vault <folder> --once", () => {
  it("asks for the brain's address when the folder has none", async () => {
    const result = await vault();

    expect(result.success).toBe(false);
    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("--address");
  });

  it("says where an app password comes from when there is none", async () => {
    const result = await vault({ address: ADDRESS }, script, {});

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("BRAIN_VAULT_PASSWORD");
    expect(result.message).toContain("Drive");
  });

  it("shows the first sync's plan and changes nothing without a yes", async () => {
    await brain.write("note", "tea", "# Tea\n");

    const result = await vault({ address: ADDRESS });

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("--yes");
    expect(printed()).toContain("tea.md");
    expect(existsSync(join(folder, "tea.md"))).toBe(false);
  });

  it("makes the first sync on a yes, and keeps the folder to that brain", async () => {
    await brain.write("note", "tea", "# Tea\n");

    const result = await vault({ address: ADDRESS }, terminal([true]));

    expect(result.success).toBe(true);
    expect(readFileSync(join(folder, "tea.md"), "utf8")).toContain("# Tea");
    expect(printed()).toContain("tea.md");
    const other = await vault({ address: "https://other.example" });
    expect(other.exitCode).toBe(2);
    expect(other.message).toContain(ADDRESS);
  });

  it("leaves everything as it was when the first sync is declined", async () => {
    await brain.write("note", "tea", "# Tea\n");

    const result = await vault({ address: ADDRESS }, terminal([false]));

    expect(result.success).toBe(true);
    expect(existsSync(join(folder, "tea.md"))).toBe(false);
  });

  it("syncs again with the address it keeps, sending up what was saved", async () => {
    await brain.write("note", "tea", "# Tea\n");
    await vault({ address: ADDRESS, yes: true });
    saved("tea.md", "# Tea\n\nThree minutes.\n");

    const result = await vault();

    expect(result.success).toBe(true);
    expect((await brain.get("note", "tea"))?.content).toContain(
      "Three minutes.",
    );
    expect(printed()).toContain("Sent up");
  });

  it("asks for the app password on a terminal and keeps it for next time, for its owner only", async () => {
    const result = await vault(
      { address: ADDRESS, yes: true },
      terminal([], { username: USERNAME, password: PASSWORD }),
      {},
    );

    expect(result.success).toBe(true);
    expect(statSync(credentialsFile()).mode & 0o777).toBe(0o600);
    const again = await vault({}, script, {});
    expect(again.success).toBe(true);
  });

  it("leaves the kept app passwords alone when their file is damaged", async () => {
    await vault(
      { address: ADDRESS, yes: true },
      terminal([], { username: USERNAME, password: PASSWORD }),
      {},
    );
    const damaged = `${readFileSync(credentialsFile(), "utf8")}x`;
    writeFileSync(credentialsFile(), damaged);

    const result = await vault(
      {},
      terminal([], { username: USERNAME, password: PASSWORD }),
      {},
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain(credentialsFile());
    expect(readFileSync(credentialsFile(), "utf8")).toBe(damaged);
  });

  it("gets an app password by confirming in the browser with --connect, and keeps it", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const opened: string[] = [];
    const result = await runVault(
      folder,
      { address: ADDRESS, once: true, yes: true, connect: true },
      {
        fetch: (request) => brain.fetch(request),
        io: script,
        env: {},
        credentialsFile: credentialsFile(),
        // The person confirms; Studio posts the app password where brain vault waits.
        openUrl: async (url): Promise<void> => {
          opened.push(url);
          // brain vault's one-time address sends the browser on to the brain.
          const asked = new URL(
            (await fetch(url, { redirect: "manual" })).headers.get(
              "location",
            ) ?? "",
          );
          opened.push(asked.href);
          await fetch(asked.searchParams.get("callback") ?? "", {
            method: "POST",
            body: new URLSearchParams({
              state: asked.searchParams.get("state") ?? "",
              username: USERNAME,
              password: PASSWORD,
            }),
          });
        },
      },
    );

    expect(result.success).toBe(true);
    expect(opened[1]).toContain("connect=vault");
    expect(existsSync(join(folder, "tea.md"))).toBe(true);
    expect((await vault({}, script, {})).success).toBe(true);
  });

  it("types the app password on a terminal when the person says no to the browser", async () => {
    let opened = false;
    const result = await runVault(
      folder,
      { address: ADDRESS, once: true, yes: true },
      {
        fetch: (request) => brain.fetch(request),
        io: terminal([false], { username: USERNAME, password: PASSWORD }),
        env: {},
        credentialsFile: credentialsFile(),
        openUrl: async (): Promise<void> => {
          opened = true;
        },
      },
    );

    expect(result.success).toBe(true);
    expect(opened).toBe(false);
  });

  it("does not open the browser for an editor unless it asks to connect", async () => {
    let opened = false;
    const result = await runVault(
      folder,
      { address: ADDRESS, once: true, yes: true },
      {
        fetch: (request) => brain.fetch(request),
        io: {
          ...terminal(),
          events: {
            plan: () => undefined,
            report: () => undefined,
            state: () => undefined,
            conflicts: () => undefined,
            settled: () => undefined,
            related: () => undefined,
            found: () => undefined,
            brains: () => undefined,
            resolved: () => undefined,
            reply: () => undefined,
            published: () => undefined,
            shapes: () => undefined,
            template: () => undefined,
            comments: () => undefined,
            commented: () => undefined,
            commentsChanged: () => undefined,
          },
        },
        env: {},
        credentialsFile: credentialsFile(),
        openUrl: async (): Promise<void> => {
          opened = true;
        },
      },
    );

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("--connect");
    expect(opened).toBe(false);
  });

  it("says --connect waits for BRAIN_VAULT_USERNAME and BRAIN_VAULT_PASSWORD to be unset", async () => {
    const result = await vault({ address: ADDRESS, connect: true });

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("unset them");
  });

  it("says the app password was refused", async () => {
    const result = await vault({ address: ADDRESS, yes: true }, script, {
      BRAIN_VAULT_USERNAME: USERNAME,
      BRAIN_VAULT_PASSWORD: "wrong",
    });

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("refused");
  });

  it("says the brain cannot be reached, and changes nothing", async () => {
    await brain.write("note", "tea", "# Tea\n");
    brain.online = false;

    const result = await vault({ address: ADDRESS, yes: true });

    expect(result.exitCode).toBe(1);
    expect(result.message).toContain("reached");
    expect(existsSync(join(folder, "tea.md"))).toBe(false);
  });

  it("names the brain version it needs when the brain is older", async () => {
    const result = await runVault(
      folder,
      { address: ADDRESS, once: true, yes: true },
      {
        fetch: async (request) => {
          const response = await brain.fetch(request);
          // A brain from before the sync endpoints answers them with a 404.
          return request.url.includes("/.brain/")
            ? { ...response, status: 404 }
            : response;
        },
        io: script,
        env: loggedIn,
        credentialsFile: credentialsFile(),
      },
    );

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain(MIN_BRAIN_VERSION);
  });

  it("deletes files gone from the folder only after a yes on a terminal", async () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    for (const id of ids) await brain.write("note", id, `# ${id}\n`);
    await vault({ address: ADDRESS, yes: true });
    for (const id of ids) rmSync(join(folder, `${id}.md`));

    const waiting = await vault();
    expect(waiting.exitCode).toBe(2);
    expect(waiting.message).toContain("wait for a yes");
    expect(await brain.get("note", "a")).not.toBeNull();

    const result = await vault({}, terminal([true]));
    expect(result.success).toBe(true);
    expect(await brain.get("note", "a")).toBeNull();
  });

  it("after a no, says the deletions are asked again at the next start", async () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    for (const id of ids) await brain.write("note", id, `# ${id}\n`);
    await vault({ address: ADDRESS, yes: true });
    for (const id of ids) rmSync(join(folder, `${id}.md`));

    // Answered where it runs, an editor or a terminal: a second brain vault
    // on a terminal could not sync the folder this one holds.
    const declined = await vault({}, terminal([false]));
    expect(declined.exitCode).toBe(2);
    expect(declined.message).toContain("asked again");
    expect(declined.message).toContain(":Brain stop, then :Brain start");
    expect(declined.message).not.toContain("on a terminal to decide");
    expect(await brain.get("note", "a")).not.toBeNull();

    const result = await vault({}, terminal([true]));
    expect(result.success).toBe(true);
    expect(await brain.get("note", "a")).toBeNull();
  });

  it("ties the folder to a brain only once a sync with it worked", async () => {
    const typo = await vault({ address: "https://brian.example" });
    expect(typo.success).toBe(false);

    const result = await vault({ address: ADDRESS, yes: true });

    expect(result.success).toBe(true);
  });

  it("takes the brain's address as typed, and keeps its path", async () => {
    await vault({ address: "brain.example/", yes: true });

    expect((await vault({ address: "https://brain.example" })).success).toBe(
      true,
    );
    const other = await vault({ address: "https://brain.example/team" });
    expect(other.exitCode).toBe(2);
    expect(other.message).toContain("https://brain.example/team");
  });

  it("says so when the folder is a file", async () => {
    writeFileSync(folder, "# Not a folder\n");

    const result = await vault({ address: ADDRESS, yes: true });

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("not a folder");
    expect(readFileSync(folder, "utf8")).toBe("# Not a folder\n");
  });

  it("stops when the folder's sync state cannot be read, rather than starting again", async () => {
    await vault({ address: ADDRESS, yes: true });
    writeFileSync(join(folder, ".rizom-brain", "state.json"), "not json");

    const result = await vault({ address: "https://other.example" });

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain(".rizom-brain/state.json");
  });

  it("says what went wrong when the folder cannot be written", async () => {
    await brain.write("note", "tea", "# Tea\n");
    mkdirSync(folder);
    chmodSync(folder, 0o500);

    const result = await vault({ address: ADDRESS, yes: true });

    chmodSync(folder, 0o700);
    expect(result.success).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain("could not be written");
  });
});

describe("where brain vault keeps app passwords", () => {
  it("is the config folder the environment names, or ~/.config when it names none", () => {
    expect(defaultCredentialsFile({ XDG_CONFIG_HOME: "/cfg" })).toBe(
      "/cfg/rizom-brain/credentials.json",
    );
    expect(defaultCredentialsFile({ XDG_CONFIG_HOME: "" })).toBe(
      defaultCredentialsFile({}),
    );
    expect(defaultCredentialsFile({})).toEndWith(
      "/.config/rizom-brain/credentials.json",
    );
  });
});

/** Wait until a condition holds, or give up after a while. */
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

/**
 * Wait until it follows: the first sync has written the folder and the
 * folder is watched. A change made before then is only found by the next
 * compare, as a file missing without being seen deleted.
 */
const untilFollowing = (): Promise<void> =>
  until(() => printed().includes("Following "));

describe("brain vault <folder>, following the brain", () => {
  it("keeps the folder in step both ways until it is stopped", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    const running = runVault(
      folder,
      { address: ADDRESS, once: false, yes: true },
      {
        fetch: (request) => brain.fetch(request),
        io: script,
        env: loggedIn,
        credentialsFile: credentialsFile(),
        signal: stop.signal,
      },
    );
    await untilFollowing();

    await brain.write("note", "coffee", "# Coffee\n");
    await until(() => existsSync(join(folder, "coffee.md")));
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nThree minutes.\n");
    await until(async () =>
      ((await brain.get("note", "tea"))?.content ?? "").includes(
        "Three minutes.",
      ),
    );
    stop.abort();
    const result = await running;

    expect(readFileSync(join(folder, "coffee.md"), "utf8")).toContain(
      "# Coffee",
    );
    expect((await brain.get("note", "tea"))?.content).toContain(
      "Three minutes.",
    );
    expect(result.success).toBe(true);
    expect(existsSync(join(folder, ".rizom-brain", "lock"))).toBe(false);
  }, 30_000);

  it("deletes in the brain a file deleted in the folder while it follows", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    const running = runVault(
      folder,
      { address: ADDRESS, once: false, yes: true },
      {
        fetch: (request) => brain.fetch(request),
        io: script,
        env: loggedIn,
        credentialsFile: credentialsFile(),
        signal: stop.signal,
      },
    );
    await untilFollowing();

    rmSync(join(folder, "tea.md"));
    await until(async () => (await brain.get("note", "tea")) === null);
    stop.abort();
    await running;

    expect(await brain.get("note", "tea")).toBeNull();
  }, 30_000);

  it("refuses a folder another brain vault is syncing", async () => {
    mkdirSync(folder, { recursive: true });
    const held = await lockFolder(folder);

    const result = await vault({ address: ADDRESS, yes: true });

    if ("release" in held) await held.release();
    expect(result.exitCode).toBe(2);
    expect(result.message).toContain(String(process.pid));
  });
});

/** `brain vault <folder>` following until `stop` is aborted. */
function following(
  stop: AbortController,
  io: VaultIo = script,
  fetch: (
    request: Parameters<TestBrain["fetch"]>[0],
  ) => ReturnType<TestBrain["fetch"]> = (request) => brain.fetch(request),
): ReturnType<typeof runVault> {
  return runVault(
    folder,
    { address: ADDRESS, once: false, yes: true },
    {
      fetch,
      io,
      env: loggedIn,
      credentialsFile: credentialsFile(),
      signal: stop.signal,
    },
  );
}

describe("brain vault <folder>, following through trouble", () => {
  it("brings a change the brain made between the first sync and the first ask for changes", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    let held: (() => void) | undefined;
    const running = following(stop, script, async (request) => {
      // The first ask for changes waits until the brain has changed.
      if (request.url.includes("/.brain/changes") && held === undefined) {
        await new Promise<void>((resolveHeld) => {
          held = resolveHeld;
        });
      }
      return brain.fetch(request);
    });
    await until(() => held !== undefined);

    await brain.write("note", "coffee", "# Coffee\n");
    held?.();
    await until(() => existsSync(join(folder, "coffee.md")));
    stop.abort();
    await running;

    expect(existsSync(join(folder, "coffee.md"))).toBe(true);
  }, 30_000);

  it("moves the brain's entry when a file is moved in the folder, rather than deleting it", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    const running = following(stop);
    await untilFollowing();

    renameSync(join(folder, "tea.md"), join(folder, "green-tea.md"));
    await until(async () => (await brain.get("note", "green-tea")) !== null);
    stop.abort();
    await running;

    expect(brain.requests.some((request) => request.startsWith("MOVE "))).toBe(
      true,
    );
    expect(await brain.get("note", "tea")).toBeNull();
    expect(await brain.get("note", "green-tea")).not.toBeNull();
  }, 30_000);

  it("keeps following after a sync the brain answered with an error", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    let failing = false;
    const running = following(stop, script, async (request) => {
      // A type folder's listing fails: the root still answers.
      if (
        failing &&
        request.method === "PROPFIND" &&
        !request.url.endsWith("/dav/")
      ) {
        return { status: 500, headers: {}, body: new Uint8Array() };
      }
      return brain.fetch(request);
    });
    await untilFollowing();

    failing = true;
    // A folder made and gone again: a full compare, listing every folder.
    mkdirSync(join(folder, "scratch"));
    rmSync(join(folder, "scratch"), { recursive: true });
    await until(() => printed().includes("A sync failed"));
    failing = false;
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nThree minutes.\n");
    await until(async () =>
      ((await brain.get("note", "tea"))?.content ?? "").includes(
        "Three minutes.",
      ),
    );
    stop.abort();
    const result = await running;

    expect(result.success).toBe(true);
    expect(printed()).toContain("A sync failed");
    expect(existsSync(join(folder, ".rizom-brain", "lock"))).toBe(false);
  }, 30_000);

  it("explains how to ask again while the current sync holds the lock", async () => {
    await brain.write("note", "tea", "# Tea\n");
    await vault({ address: ADDRESS, yes: true });
    rmSync(join(folder, "tea.md"));
    const stop = new AbortController();
    const running = following(stop, terminal([false]));
    try {
      await until(() => printed().includes("Nothing was deleted"));
      expect(printed()).toContain(":Brain stop, then :Brain start");
      expect(printed()).not.toContain("on a terminal to decide");
      expect(existsSync(join(folder, ".rizom-brain", "lock"))).toBe(true);
      expect(await brain.get("note", "tea")).not.toBeNull();
    } finally {
      stop.abort();
      await running;
    }
    expect((await vault({}, terminal([true]))).success).toBe(true);
    expect(await brain.get("note", "tea")).toBeNull();
  }, 30_000);

  it("stops at once while a deletion question is open", async () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    for (const id of ids) await brain.write("note", id, `# ${id}\n`);
    await vault({ address: ADDRESS, yes: true });
    for (const id of ids) rmSync(join(folder, `${id}.md`));
    let asked = false;
    const stop = new AbortController();
    const running = following(stop, {
      ...terminal(),
      confirm: (_question, signal): Promise<boolean> => {
        asked = true;
        return new Promise((answer) => {
          signal?.addEventListener("abort", () => answer(false));
        });
      },
    });
    await until(() => asked);

    stop.abort();
    const started = Date.now();
    const result = await running;

    expect(Date.now() - started).toBeLessThan(2_000);
    expect(result.success).toBe(true);
    expect(await brain.get("note", "a")).not.toBeNull();
  }, 30_000);

  it("sends up a save made while the brain was away once it answers again", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    const running = following(stop);
    await untilFollowing();

    brain.online = false;
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nThree minutes.\n");
    await Bun.sleep(3_500);
    brain.online = true;
    await until(
      async () =>
        printed().includes("answers again") &&
        ((await brain.get("note", "tea"))?.content ?? "").includes(
          "Three minutes.",
        ),
      35_000,
    );
    stop.abort();
    await running;

    expect(printed()).toContain("answers again");
    expect((await brain.get("note", "tea"))?.content).toContain(
      "Three minutes.",
    );
  }, 60_000);

  it("stops following when the folder itself is deleted", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    const running = following(stop);
    await untilFollowing();

    rmSync(folder, { recursive: true, force: true });
    const result = await running;

    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("is gone");
  }, 30_000);

  it("says it was stopped when --once is stopped before it is done", async () => {
    const stop = new AbortController();
    stop.abort();

    const result = await runVault(
      folder,
      { address: ADDRESS, once: true, yes: true },
      {
        // As the real one: a stopped request ends without an answer.
        fetch: async (request) => {
          if (stop.signal.aborted)
            throw new Error("The operation was aborted.");
          return brain.fetch(request);
        },
        io: script,
        env: loggedIn,
        credentialsFile: credentialsFile(),
        signal: stop.signal,
      },
    );

    expect(result.exitCode).toBe(130);
    expect(existsSync(join(folder, ".rizom-brain", "lock"))).toBe(false);
  });

  it("keeps following when a file it cannot read appears", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    const running = following(stop);
    await untilFollowing();

    writeFileSync(join(folder, "secret.md"), "# Secret\n");
    chmodSync(join(folder, "secret.md"), 0o000);
    await Bun.sleep(4_000);
    writeFileSync(join(folder, "tea.md"), "# Tea\n\nThree minutes.\n");
    await until(async () =>
      ((await brain.get("note", "tea"))?.content ?? "").includes(
        "Three minutes.",
      ),
    );
    stop.abort();
    const result = await running;
    chmodSync(join(folder, "secret.md"), 0o600);

    expect(result.success).toBe(true);
  }, 30_000);

  it("keeps a move a move when the brain changes something at the same moment", async () => {
    await brain.write("note", "tea", "# Tea\n");
    const stop = new AbortController();
    const running = following(stop);
    await untilFollowing();

    renameSync(join(folder, "tea.md"), join(folder, "green-tea.md"));
    await Bun.sleep(1_200);
    await brain.write("note", "coffee", "# Coffee\n");
    await until(
      async () =>
        (await brain.get("note", "green-tea")) !== null &&
        existsSync(join(folder, "coffee.md")),
    );
    await Bun.sleep(3_000);
    stop.abort();
    await running;

    expect(brain.requests.some((request) => request.startsWith("MOVE "))).toBe(
      true,
    );
    expect(
      brain.requests.some((request) =>
        request.startsWith("DELETE /dav/tea.md"),
      ),
    ).toBe(false);
    expect(printed()).not.toContain("wait for a yes");
  }, 30_000);
});

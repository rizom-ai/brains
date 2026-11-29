import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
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
import { runVault, type VaultIo } from "../src/commands/vault";
import { defaultCredentialsFile } from "../src/lib/vault-credentials";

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
  options: { address?: string; once?: boolean; yes?: boolean } = {},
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

  it("says following the brain is not here yet without --once", async () => {
    const result = await vault({ address: ADDRESS, once: false });

    expect(result.success).toBe(false);
    expect(result.exitCode).toBe(2);
    expect(result.message).toContain("--once");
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

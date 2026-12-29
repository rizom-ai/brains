import { afterEach, describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import {
  openBrain,
  PASSWORD,
  serveBrain,
  USERNAME,
  type ServedBrain,
  type TestBrain,
} from "@brains/vault-sync/test";

let brain: TestBrain | undefined;
let server: ServedBrain | undefined;
let home: string | undefined;
afterEach(async () => {
  // The brain first: closing it answers the ask for changes it holds.
  await brain?.close();
  await server?.stop();
  if (home) rmSync(home, { recursive: true, force: true });
});

/** The in-process brain on a real port, as a deployed brain answers. */
async function servedBrain(): Promise<{ brain: TestBrain; address: string }> {
  const opened = await openBrain();
  brain = opened;
  const served = serveBrain(opened);
  server = served;
  return { brain: opened, address: served.address };
}

async function until(holds: () => boolean, ms = 15_000): Promise<void> {
  const deadline = Date.now() + ms;
  const tick = async (): Promise<void> => {
    if (holds() || Date.now() > deadline) return;
    await Bun.sleep(50);
    return tick();
  };
  await tick();
}

describe("brain vault as a process", () => {
  it("follows the brain until Ctrl+C, then stops cleanly and lets go of the folder", async () => {
    const served = await servedBrain();
    await served.brain.write("note", "tea", "# Tea\n");
    home = mkdtempSync(join(tmpdir(), "brain-vault-process-"));
    const folder = join(home, "notes");

    const child = Bun.spawn(
      [
        "bun",
        join(import.meta.dir, "..", "src", "index.ts"),
        "vault",
        folder,
        "--address",
        served.address,
        "--yes",
      ],
      {
        cwd: home,
        env: {
          ...process.env,
          BRAIN_VAULT_USERNAME: USERNAME,
          BRAIN_VAULT_PASSWORD: PASSWORD,
          XDG_CONFIG_HOME: join(home, "config"),
        },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    await until(() => existsSync(join(folder, "tea.md")));
    await served.brain.write("note", "coffee", "# Coffee\n");
    await until(() => existsSync(join(folder, "coffee.md")));

    child.kill("SIGINT");
    const signalled = Date.now();
    const code = await child.exited;
    const exitedIn = Date.now() - signalled;
    const said = await new Response(child.stdout).text();

    expect(existsSync(join(folder, "coffee.md"))).toBe(true);
    expect(said).toContain("Following");
    expect(said).toContain("Stopped.");
    expect(code).toBe(0);
    // Its held ask for changes is stopped, not waited out.
    expect(exitedIn).toBeLessThan(3_000);
    expect(existsSync(join(folder, ".rizom-brain", "lock"))).toBe(false);
  }, 60_000);

  it("talks JSON lines with an editor, and ends when the editor closes its side", async () => {
    const served = await servedBrain();
    await served.brain.write("note", "tea", "# Tea\n");
    home = mkdtempSync(join(tmpdir(), "brain-vault-process-"));
    const folder = join(home, "notes");

    const child = Bun.spawn(
      [
        "bun",
        join(import.meta.dir, "..", "src", "index.ts"),
        "vault",
        folder,
        "--address",
        served.address,
        "--json",
      ],
      {
        cwd: home,
        env: {
          ...process.env,
          BRAIN_VAULT_USERNAME: USERNAME,
          BRAIN_VAULT_PASSWORD: PASSWORD,
          XDG_CONFIG_HOME: join(home, "config"),
        },
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const events: Record<string, unknown>[] = [];
    void (async (): Promise<void> => {
      const decoder = new TextDecoder();
      let pending = "";
      for await (const chunk of child.stdout) {
        pending += decoder.decode(chunk, { stream: true });
        const lines = pending.split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) {
          if (line.trim() !== "") {
            events.push(eventOf(line));
          }
        }
      }
    })();
    await until(() => events.some((event) => event["type"] === "ask"));
    const ask = events.find((event) => event["type"] === "ask");
    void child.stdin.write(
      `${JSON.stringify({ type: "answer", id: ask?.["id"], yes: true })}\n`,
    );
    await until(() => existsSync(join(folder, "tea.md")));

    // Told to stop, its input left open, as an editor that stays may leave it.
    void child.stdin.write(`${JSON.stringify({ type: "stop" })}\n`);
    const closed = Date.now();
    const code = await child.exited;
    const said = await new Response(child.stderr).text();
    await Bun.sleep(50);

    expect(said).toBe("");
    expect(code).toBe(0);
    expect(Date.now() - closed).toBeLessThan(3_000);
    expect(events.find((event) => event["type"] === "done")).toEqual({
      type: "done",
      exitCode: 0,
    });
    expect(events.some((event) => event["type"] === "plan")).toBe(true);
  }, 60_000);
});

/** A JSON line brain vault wrote: an object, whatever its fields. */
const eventOf = (line: string): Record<string, unknown> =>
  z.record(z.string(), z.unknown()).parse(JSON.parse(line));

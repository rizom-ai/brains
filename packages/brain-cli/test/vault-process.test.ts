import { afterEach, describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  openBrain,
  PASSWORD,
  USERNAME,
  type TestBrain,
} from "@brains/vault-sync/test";

let brain: TestBrain | undefined;
let server: ReturnType<typeof Bun.serve> | undefined;
let home: string | undefined;
afterEach(async () => {
  // The brain first: closing it answers the ask for changes it holds.
  await brain?.close();
  await server?.stop(true);
  if (home) rmSync(home, { recursive: true, force: true });
});

/** The in-process brain on a real port, as a deployed brain answers. */
async function servedBrain(): Promise<{ brain: TestBrain; address: string }> {
  const opened = await openBrain();
  brain = opened;
  server = Bun.serve({
    port: 0,
    // As the brain's own host has it: the change feed holds an ask for 25 s.
    idleTimeout: 255,
    fetch: async (request) => {
      const { pathname, search } = new URL(request.url);
      const body = new Uint8Array(await request.arrayBuffer());
      // A client that goes away is not waited for, as a real host does not.
      const gone = new Promise<undefined>((resolveGone) => {
        request.signal.addEventListener("abort", () => resolveGone(undefined));
      });
      const answer = await Promise.race([
        opened.fetch({
          url: `https://brain.example${pathname}${search}`,
          method: request.method,
          headers: Object.fromEntries(request.headers),
          body,
        }),
        gone,
      ]);
      if (answer === undefined) return new Response(null, { status: 499 });
      return new Response(new Uint8Array(answer.body), {
        status: answer.status,
        headers: answer.headers,
      });
    },
  });
  return { brain: opened, address: `http://localhost:${server.port}` };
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
});

import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  openBrain,
  PASSWORD,
  serveBrain,
  USERNAME,
  type ServedBrain,
  type TestBrain,
} from "@brains/vault-sync/test";

let brain: TestBrain | undefined;
let served: ServedBrain | undefined;
let home: string | undefined;
afterEach(async () => {
  await brain?.close();
  await served?.stop();
  if (home) rmSync(home, { recursive: true, force: true });
});

const root = join(import.meta.dir, "..");
const cli = join(root, "..", "brain-cli", "src", "index.ts");

/**
 * Neovim with the plugin, the real `brain vault --json` and a brain on a
 * port: the walking skeleton, front to end.
 */
describe("Rizom Brain in Neovim, with brain vault and a brain", () => {
  it("brings the brain's note into a buffer, sends a save back, comments on its words and adds a suggested comment", async () => {
    brain = await openBrain();
    served = serveBrain(brain);
    await brain.write("note", "tea", "# Tea\n");
    // What the brain took from a conversation about the note.
    await brain.propose({
      entityType: "note",
      entityId: "tea",
      quote: "Tea",
      remarks: [
        {
          by: "usr_colleague",
          name: "Colleague",
          at: "2026-12-24T13:40:00.000Z",
          text: "Which tea?",
        },
      ],
      conversationId: "room-tea",
      place: "Tea club",
      key: "room-tea:12",
    });
    home = mkdtempSync(join(tmpdir(), "rizom-brain-nvim-"));

    const nvim = Bun.spawn(
      [
        "nvim",
        "--headless",
        "--noplugin",
        "-u",
        "NONE",
        "-l",
        join(import.meta.dir, "e2e.lua"),
      ],
      {
        cwd: home,
        env: {
          ...process.env,
          RB_ROOT: root,
          RB_FOLDER: join(home, "notes"),
          RB_CLI: cli,
          RB_ADDRESS: served.address,
          RB_ARRIVED: join(home, "arrived"),
          BRAIN_VAULT_USERNAME: USERNAME,
          BRAIN_VAULT_PASSWORD: PASSWORD,
          XDG_CONFIG_HOME: join(home, "config"),
        },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    // Tell Neovim the moment the save is in the brain.
    const opened = brain;
    const watching = setInterval(() => {
      void opened.get("note", "tea").then((entry) => {
        if (entry?.content.includes("Written in Neovim.") && home) {
          writeFileSync(join(home, "arrived"), "");
        }
      });
    }, 50);
    const code = await nvim.exited;
    clearInterval(watching);
    const said = await new Response(nvim.stderr).text();

    // Its notices go to standard error when headless; a failure says why there.
    expect(said).not.toContain("never");
    expect(code).toBe(0);
    expect((await brain.get("note", "tea"))?.content).toContain(
      "Written in Neovim.",
    );
  }, 60_000);
});

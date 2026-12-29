import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
// Asynchronous: the brain the drive reaches answers from this same process,
// so a call that blocks it would wait for itself.
import { access, readFile, rename, unlink, writeFile } from "node:fs/promises";
import {
  openBrain,
  PASSWORD,
  serveBrain,
  USERNAME,
  type ServedBrain,
  type TestBrain,
} from "../src/test";

/**
 * The drive as Windows mounts it: through its own WebDAV client, the
 * WebClient service that File Explorer and `net use` share, over HTTPS as a
 * deployed brain serves it. Runs only on Windows, where CI gives it a
 * certificate the machine trusts (WINDOWS_DRIVE_CERT / _KEY, PEM files).
 */
const onWindows =
  process.platform === "win32" &&
  process.env["WINDOWS_DRIVE_CERT"] !== undefined &&
  process.env["WINDOWS_DRIVE_KEY"] !== undefined;

const DRIVE = "W:";
const at = (name: string): string => `${DRIVE}\\${name}`;

let brain: TestBrain | undefined;
let served: ServedBrain | undefined;

/** The brain the drive serves, once it is open. */
function opened(): TestBrain {
  if (!brain) throw new Error("The brain did not open");
  return brain;
}

/** Run a Windows command; its output, or a failure with it. */
async function run(command: string[]): Promise<string> {
  const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) {
    throw new Error(`${command.join(" ")} exited ${code}: ${out}${err}`);
  }
  return out;
}

/** Wait until a check holds, as Windows writes back a moment later. */
async function until(
  holds: () => Promise<boolean>,
  what: string,
): Promise<void> {
  const deadline = Date.now() + 20_000;
  const tick = async (): Promise<void> => {
    if (await holds()) return;
    if (Date.now() > deadline) throw new Error(`waited in vain for ${what}`);
    await Bun.sleep(250);
    return tick();
  };
  await tick();
}

describe.skipIf(!onWindows)("the drive, mounted by Windows", () => {
  beforeAll(async () => {
    brain = await openBrain();
    await opened().write("note", "tea", "# Tea\n\nSteep it.\n");
    served = serveBrain(opened(), {
      cert: readFileSync(process.env["WINDOWS_DRIVE_CERT"] ?? "", "utf8"),
      key: readFileSync(process.env["WINDOWS_DRIVE_KEY"] ?? "", "utf8"),
    });
    await run([
      "net",
      "use",
      DRIVE,
      `${served.address}/dav/`,
      PASSWORD,
      `/user:${USERNAME}`,
      "/persistent:no",
    ]);
  }, 60_000);

  afterAll(async () => {
    await run(["net", "use", DRIVE, "/delete", "/y"]).catch(() => "");
    await brain?.close();
    await served?.stop();
  });

  it("lists the brain's notes and reads one", async () => {
    // Listed by Windows itself: Bun's listing of a network drive ends each
    // name with a NUL.
    const listed = await run(["cmd", "/c", "dir", "/b", `${DRIVE}\\`]);
    expect(listed.split(/\r?\n/)).toContain("tea.md");
    expect(await readFile(at("tea.md"), "utf8")).toBe("# Tea\n\nSteep it.\n");
  });

  it("makes a note in the brain from a new file", async () => {
    await writeFile(at("coffee.md"), "# Coffee\n");
    await until(
      async () =>
        (await opened().get("note", "coffee"))?.content.includes("# Coffee") ??
        false,
      "the new note in the brain",
    );
    expect((await opened().get("note", "coffee"))?.content).toContain(
      "# Coffee",
    );
  });

  it("saves an edit into the brain", async () => {
    await writeFile(at("tea.md"), "# Tea\n\nThree minutes.\n");
    await until(
      async () =>
        (await opened().get("note", "tea"))?.content.includes(
          "Three minutes.",
        ) ?? false,
      "the edit in the brain",
    );
    expect((await opened().get("note", "tea"))?.content).toContain(
      "Three minutes.",
    );
  });

  it("keeps a note's text while its file is emptied, and saves what is written next", async () => {
    const saves = (): number =>
      opened().requests.filter((request) => request === "PUT /dav/tea.md")
        .length;
    const before = saves();
    await writeFile(at("tea.md"), "");
    await until(async () => saves() > before, "the empty save");
    expect((await opened().get("note", "tea"))?.content).toContain(
      "Three minutes.",
    );

    await writeFile(at("tea.md"), "# Tea\n\nFour minutes.\n");
    await until(
      async () =>
        (await opened().get("note", "tea"))?.content.includes(
          "Four minutes.",
        ) ?? false,
      "the text written after it",
    );
    expect((await opened().get("note", "tea"))?.content).toContain(
      "Four minutes.",
    );
  });

  it("renames a note in the brain", async () => {
    await rename(at("coffee.md"), at("espresso.md"));
    await until(
      async () =>
        (await opened().get("note", "espresso")) !== null &&
        (await opened().get("note", "coffee")) === null,
      "the rename in the brain",
    );
    expect(await opened().get("note", "espresso")).not.toBeNull();
    expect(await opened().get("note", "coffee")).toBeNull();
  });

  it("deletes a note from the brain", async () => {
    await unlink(at("espresso.md"));
    await until(
      async () => (await opened().get("note", "espresso")) === null,
      "the delete in the brain",
    );
    expect(
      await access(at("espresso.md")).then(
        () => true,
        () => false,
      ),
    ).toBe(false);
  });
});

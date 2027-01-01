import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { emptyState } from "../src";
import {
  FOLDER_STATE_DIR,
  FolderVault,
  folderStateStore,
  lockFolder,
} from "../src/folder";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "folder-vault-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
/** Whether the work failed, once it has settled. */
const failed = (work: Promise<unknown>): Promise<boolean> =>
  work.then(
    () => false,
    () => true,
  );
const text = (path: string): string => readFileSync(join(root, path), "utf8");

/** Write a file as the person's editor would. */
function edit(path: string, content: string, at?: Date): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
  if (at) utimesSync(join(root, path), at, at);
}

const longAgo = new Date(2026, 0, 1);

describe("a folder as a vault", () => {
  it("lists its files by path, leaving out every hidden folder and file", async () => {
    edit("tea.md", "# Tea\n");
    edit("post/a/first.md", "# First\n");
    edit(".rizom-brain/state.json", "{}");
    edit(".git/HEAD", "ref\n");
    edit("post/.draft.md", "# Hidden\n");

    expect(await new FolderVault(root).listFiles()).toEqual([
      "post/a/first.md",
      "tea.md",
    ]);
  });

  it("is empty while the folder is not there yet", async () => {
    expect(await new FolderVault(join(root, "new")).listFiles()).toEqual([]);
  });

  it("reads, writes with its folders, and tells a file's size and time", async () => {
    const vault = new FolderVault(root);

    await vault.write("post/new/first.md", bytes("# First\n"));

    expect(text("post/new/first.md")).toBe("# First\n");
    expect(
      new TextDecoder().decode(await vault.read("post/new/first.md")),
    ).toBe("# First\n");
    expect((await vault.stat("post/new/first.md"))?.size).toBe(8);
    expect(await vault.stat("gone.md")).toBeUndefined();
    expect(await vault.stat("post")).toBeUndefined();
    expect(await vault.exists("post/new/first.md")).toBe(true);
    expect(await vault.exists("gone.md")).toBe(false);
  });

  it("leaves no temporary file next to what it wrote", async () => {
    const vault = new FolderVault(root);

    await vault.write("tea.md", bytes("# Tea\n"));

    expect(await vault.listFiles()).toEqual(["tea.md"]);
    expect(existsSync(join(root, ".tea.md.rizom-brain"))).toBe(false);
  });

  it("writes many files into one folder at once", async () => {
    const vault = new FolderVault(root);
    const names = ["a", "b", "c", "d", "e", "f"];

    await Promise.all(
      names.map((name) => vault.write(`post/${name}.md`, bytes(name))),
    );

    expect(await vault.listFiles()).toEqual(
      names.map((name) => `post/${name}.md`),
    );
  });

  it("replaces a text only while it still holds what was expected", async () => {
    const vault = new FolderVault(root);
    edit("tea.md", "# Tea\n");

    expect(await vault.replaceText("tea.md", "# Coffee\n", "# Brain\n")).toBe(
      false,
    );
    expect(text("tea.md")).toBe("# Tea\n");
    expect(await vault.replaceText("tea.md", "# Tea\n", "# Brain\n")).toBe(
      true,
    );
    expect(text("tea.md")).toBe("# Brain\n");
  });

  it("is busy with a file the person saved a moment ago, not one it wrote itself", async () => {
    let now = longAgo.getTime() + 60_000;
    const vault = new FolderVault(root, { now: (): number => now });
    edit("tea.md", "# Tea\n", new Date(now - 500));
    edit("old.md", "# Old\n", longAgo);

    expect(vault.isBusy("tea.md")).toBe(true);
    expect(vault.isBusy("old.md")).toBe(false);
    expect(vault.isBusy("gone.md")).toBe(false);

    now = Date.now();
    await vault.write("mine.md", bytes("# Mine\n"));
    expect(vault.isBusy("mine.md")).toBe(false);
  });

  it("is not busy with a file the editor says it saved, even a moment ago", async () => {
    const vault = new FolderVault(root);
    edit("tea.md", "# Tea\n");
    expect(vault.isBusy("tea.md")).toBe(true);

    vault.settled("tea.md");

    expect(vault.isBusy("tea.md")).toBe(false);
    // A save after that one is the person's again.
    await Bun.sleep(20);
    edit("tea.md", "# Tea, again\n");
    expect(vault.isBusy("tea.md")).toBe(true);
  });

  it("is busy with a file the editor holds unsaved changes for", () => {
    const vault = new FolderVault(root);
    edit("tea.md", "# Tea\n", longAgo);

    vault.setUnsaved(["tea.md"]);
    expect(vault.isBusy("tea.md")).toBe(true);

    vault.setUnsaved([]);
    expect(vault.isBusy("tea.md")).toBe(false);
  });

  it("moves a deleted file into its own trash, where it can be found again", async () => {
    const vault = new FolderVault(root, {
      now: (): number => new Date(2026, 10, 28, 9, 30, 15).getTime(),
    });
    edit("post/first.md", "# First\n");

    await vault.trash("post/first.md");

    expect(await vault.exists("post/first.md")).toBe(false);
    expect(await vault.listFiles()).toEqual([]);
    const trashed = join(
      root,
      FOLDER_STATE_DIR,
      "trash",
      "2026-11-28 09.30.15",
      "post/first.md",
    );
    expect(readFileSync(trashed, "utf8")).toBe("# First\n");
  });

  it("moves a file, making the folders it goes to", async () => {
    const vault = new FolderVault(root);
    edit("tea.md", "# Tea\n");

    await vault.rename("tea.md", "post/tea.md");

    expect(await vault.listFiles()).toEqual(["post/tea.md"]);
  });
});

describe("a folder as a vault, at its edges", () => {
  describe("where symbolic links lead elsewhere", () => {
    let elsewhere: string;
    beforeEach(() => {
      elsewhere = mkdtempSync(join(tmpdir(), "folder-vault-elsewhere-"));
      writeFileSync(join(elsewhere, "tea.md"), "# Mine\n");
    });
    afterEach(() => rmSync(elsewhere, { recursive: true, force: true }));

    it("lists the links apart, and nothing they lead to", async () => {
      edit("post/first.md", "# First\n");
      symlinkSync(elsewhere, join(root, "document"));
      symlinkSync(root, join(root, "post/loop"));
      symlinkSync(join(elsewhere, "tea.md"), join(root, "tea.md"));
      symlinkSync(join(elsewhere, "gone.md"), join(root, "gone.md"));
      const vault = new FolderVault(root);

      expect(await vault.listFiles()).toEqual(["post/first.md"]);
      expect(await vault.links()).toEqual([
        "document",
        "gone.md",
        "post/loop",
        "tea.md",
      ]);
      expect(await vault.stat("tea.md")).toBeUndefined();
      expect(await vault.stat("document/tea.md")).toBeUndefined();
      expect(await vault.isFolder("document")).toBe(false);
      // Something is there, so nothing takes it for deleted.
      expect(await vault.exists("gone.md")).toBe(true);
      expect(await vault.exists("document/none.md")).toBe(true);
    });

    it("reads, writes, moves and deletes nothing through a link", async () => {
      edit("mine.md", "# Mine\n");
      symlinkSync(elsewhere, join(root, "post"));
      symlinkSync(join(elsewhere, "tea.md"), join(root, "tea.md"));
      const vault = new FolderVault(root);

      for (const attempt of [
        (): Promise<unknown> => vault.read("tea.md"),
        (): Promise<unknown> => vault.write("tea.md", bytes("# Brain\n")),
        (): Promise<unknown> => vault.write("post/a/new.md", bytes("x")),
        (): Promise<unknown> => vault.trash("post/tea.md"),
        (): Promise<unknown> => vault.rename("post/tea.md", "b.md"),
        (): Promise<unknown> => vault.rename("mine.md", "post/mine.md"),
      ])
        expect(await attempt().catch(String)).toContain("is a symbolic link");

      expect(lstatSync(join(root, "tea.md")).isSymbolicLink()).toBe(true);
      expect(readdirSync(elsewhere)).toEqual(["tea.md"]);
      expect(readFileSync(join(elsewhere, "tea.md"), "utf8")).toBe("# Mine\n");
      expect(text("mine.md")).toBe("# Mine\n");
    });

    it("keeps its own state and lock behind no link", async () => {
      symlinkSync(elsewhere, join(root, FOLDER_STATE_DIR));

      expect(await lockFolder(root).catch(String)).toContain(
        "is a symbolic link",
      );
      expect(
        await folderStateStore(root).save(emptyState()).catch(String),
      ).toContain("is a symbolic link");
      expect(readdirSync(elsewhere)).toEqual(["tea.md"]);
    });
  });

  it("keeps a file's permissions when it writes a new version", async () => {
    edit("tea.md", "# Tea\n");
    chmodSync(join(root, "tea.md"), 0o600);

    await new FolderVault(root).write("tea.md", bytes("# Brain\n"));

    expect(statSync(join(root, "tea.md")).mode & 0o777).toBe(0o600);
  });

  it("refuses a path that would leave the folder", async () => {
    const vault = new FolderVault(root);

    const paths = ["../evil.md", "post/../../evil.md", "x\\..\\evil.md", ""];
    const failures = await Promise.all(
      paths.map((path) =>
        vault.write(path, bytes("x")).then(
          () => undefined,
          (error: unknown) => error,
        ),
      ),
    );

    for (const failure of failures) {
      expect(String(failure)).toContain("not in the folder");
    }
    expect(existsSync(join(root, "..", "evil.md"))).toBe(false);
  });

  it("is busy with a file saved just now, its time a little ahead of the clock", () => {
    edit("tea.md", "# Tea\n");
    // A time with a fraction of a millisecond, as a file system keeps it.
    const saved = (longAgo.getTime() + 0.75) / 1000;
    utimesSync(join(root, "tea.md"), saved, saved);
    const at = statSync(join(root, "tea.md")).mtimeMs;

    expect(
      new FolderVault(root, { now: (): number => Math.floor(at) }).isBusy(
        "tea.md",
      ),
    ).toBe(true);
  });

  it("is not busy with a file whose time is ahead of the clock", () => {
    const now = longAgo.getTime();
    edit("tea.md", "# Tea\n", new Date(now + 3_600_000));

    expect(
      new FolderVault(root, { now: (): number => now }).isBusy("tea.md"),
    ).toBe(false);
  });
});
describe("the sync state of a folder", () => {
  it("starts empty, and is kept in the folder's hidden state folder", async () => {
    const store = folderStateStore(root);

    expect(await store.load()).toEqual(emptyState());
    await store.save({
      ...emptyState("https://brain.example"),
      initialized: true,
    });

    const kept: unknown = JSON.parse(
      readFileSync(join(root, FOLDER_STATE_DIR, "state.json"), "utf8"),
    );
    expect(kept).toMatchObject({ initialized: true });
    expect(await store.load()).toMatchObject({
      initialized: true,
      address: "https://brain.example",
    });
  });

  it("starts empty when what is kept cannot be read", async () => {
    edit(`${FOLDER_STATE_DIR}/state.json`, "not json");

    expect(await folderStateStore(root).load()).toEqual(emptyState());
  });
});

/**
 * A folder deleted while it is followed: nothing written afterwards makes
 * it again, or following would take it for still there and never stop.
 */
describe("a folder that was deleted", () => {
  it("is not made again by a file written into it", async () => {
    const vault = new FolderVault(root);
    rmSync(root, { recursive: true, force: true });

    expect(await failed(vault.write("tea.md", bytes("# Tea\n")))).toBe(true);
    expect(await failed(vault.write("post/tea.md", bytes("# Tea\n")))).toBe(
      true,
    );
    expect(existsSync(root)).toBe(false);
  });

  it("is not made again by its sync state being kept", async () => {
    rmSync(root, { recursive: true, force: true });

    expect(await failed(folderStateStore(root).save(emptyState()))).toBe(true);
    expect(existsSync(root)).toBe(false);
  });

  it("is not made again by a file put in its trash", async () => {
    const vault = new FolderVault(root);
    rmSync(root, { recursive: true, force: true });

    expect(await failed(vault.trash("tea.md"))).toBe(true);
    expect(existsSync(root)).toBe(false);
  });
});

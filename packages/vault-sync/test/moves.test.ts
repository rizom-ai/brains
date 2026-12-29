import { afterEach, describe, expect, it } from "bun:test";
import type { HttpResponse } from "../src";
import { connect, fresh, stored, type Synced } from "../src/test";

let synced: Synced | undefined;
afterEach(async () => synced?.brain.close());

const moves = (made: Synced): string[] =>
  made.brain.requests.filter((request) => request.startsWith("MOVE "));

/**
 * A file moved in the vault without the editor telling of it, as a folder
 * watcher or a file manager does: one file gone, one with its content new.
 */
describe("a file moved in the vault without the editor telling", () => {
  it("is moved in the brain, keeping the entry", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);

    await synced.vault.rename("tea.md", "green-tea.md");
    const report = await synced.engine.sync();

    expect(moves(synced)).toHaveLength(1);
    expect(report.moved).toEqual([{ from: "tea.md", to: "green-tea.md" }]);
    expect(await stored(synced, "tea")).toBeUndefined();
    expect(await stored(synced, "green-tea")).toContain("# Tea");
    expect(report.uploaded).toEqual([]);
    expect(report.decision).toBeUndefined();
  });

  it("is moved when the editor noted it as deleted first", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);

    await synced.vault.rename("tea.md", "green-tea.md");
    await synced.engine.noteDeleted("tea.md");
    const report = await synced.engine.sync();

    expect(report.moved).toEqual([{ from: "tea.md", to: "green-tea.md" }]);
    expect(report.deletedInBrain).toEqual([]);
    expect(await stored(synced, "green-tea")).toContain("# Tea");
  });

  it("is moved together with the others when a whole folder moves", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await synced.brain.write("note", "coffee", "# Coffee\n");
    await connect(synced);

    await synced.vault.rename("tea.md", "drinks.md");
    await synced.vault.rename("coffee.md", "beans.md");
    const report = await synced.engine.sync();

    expect(report.moved).toEqual([
      { from: "coffee.md", to: "beans.md" },
      { from: "tea.md", to: "drinks.md" },
    ]);
  });

  it("is a deletion and a new entry when it was changed as well", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);

    await synced.vault.rename("tea.md", "green-tea.md");
    synced.vault.setText("green-tea.md", "# Green tea\n");
    const report = await synced.engine.sync();

    expect(moves(synced)).toEqual([]);
    expect(report.uploaded).toEqual(["green-tea.md"]);
    expect(report.decision?.localMissing).toEqual(["tea.md"]);
  });

  it("is not paired when two files gone hold the same text", async () => {
    synced = await fresh();
    await synced.brain.write("note", "one", "# Same\n");
    await synced.brain.write("note", "two", "# Same\n");
    await connect(synced);

    await synced.vault.rename("one.md", "three.md");
    await synced.vault.trash("two.md");
    const report = await synced.engine.sync();

    expect(moves(synced)).toEqual([]);
    expect(report.moved).toEqual([]);
    expect(report.uploaded).toEqual(["three.md"]);
  });

  it("is not paired when the brain changed the entry meanwhile", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);

    await synced.vault.rename("tea.md", "green-tea.md");
    await synced.brain.write("note", "tea", "# Tea\n\nFrom the brain.\n");
    const report = await synced.engine.sync();

    expect(moves(synced)).toEqual([]);
    expect(report.moved).toEqual([]);
    expect(synced.vault.text("tea.md")).toContain("From the brain.");
  });

  it("is not paired when it is not a note, which the brain cannot move: the vault keeps the move", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);
    await synced.vault.write(
      "image/cup.png",
      new Uint8Array([137, 80, 78, 71, 1]),
    );
    await synced.engine.sync();

    await synced.vault.rename("image/cup.png", "image/mug.png");
    const report = await synced.engine.sync();

    expect(moves(synced)).toEqual([]);
    expect(report.moved).toEqual([]);
    expect(await synced.vault.exists("image/mug.png")).toBe(true);
    expect(await synced.vault.exists("image/cup.png")).toBe(false);
  });

  it("is moved back, and nothing doubled, when the brain refuses the move", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);
    const answering = synced.brain.fetch;
    synced.brain.fetch = async (request): Promise<HttpResponse> =>
      request.method === "MOVE"
        ? { status: 409, headers: {}, body: new TextEncoder().encode("Taken") }
        : answering(request);

    await synced.vault.rename("tea.md", "green-tea.md");
    const report = await synced.engine.sync();

    expect(report.moved).toEqual([]);
    expect(await synced.vault.exists("tea.md")).toBe(true);
    expect(await synced.vault.exists("green-tea.md")).toBe(false);
    expect(await stored(synced, "green-tea")).toBeUndefined();
    expect(report.decision).toBeUndefined();
  });

  it("is left for the next sync, and nothing doubled, when the brain cannot move it yet", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);
    const answering = synced.brain.fetch;
    let failing = true;
    synced.brain.fetch = async (request): Promise<HttpResponse> =>
      request.method === "MOVE" && failing
        ? { status: 500, headers: {}, body: new Uint8Array() }
        : answering(request);

    await synced.vault.rename("tea.md", "green-tea.md");
    await synced.engine.sync();
    expect(await stored(synced, "green-tea")).toBeUndefined();
    failing = false;
    const report = await synced.engine.sync();

    expect(await stored(synced, "green-tea")).toContain("# Tea");
    expect(await stored(synced, "tea")).toBeUndefined();
    expect(await synced.vault.exists("green-tea.md")).toBe(true);
    expect(report.decision).toBeUndefined();
  });

  describe("while the brain cannot move it yet", () => {
    const renamedAndEdited = async (): Promise<{
      made: Synced;
      recover: () => void;
    }> => {
      const made = await fresh();
      synced = made;
      await made.brain.write("note", "tea", "# Tea\n");
      await connect(made);
      const answering = made.brain.fetch;
      made.brain.fetch = async (request): Promise<HttpResponse> =>
        request.method === "MOVE"
          ? { status: 500, headers: {}, body: new Uint8Array() }
          : answering(request);
      await made.vault.rename("tea.md", "green-tea.md");
      await made.engine.noteRenamed("tea.md", "green-tea.md");
      made.vault.setText("green-tea.md", "# Green tea\n");
      return {
        made,
        recover: (): void => {
          made.brain.fetch = answering;
        },
      };
    };

    it.each(["sync", "syncFile"] as const)(
      "is not sent as a new entry when it was edited, by %s",
      async (how) => {
        const { made, recover } = await renamedAndEdited();
        const report = await (how === "sync"
          ? made.engine.sync()
          : made.engine.syncFile("green-tea.md"));

        expect(await stored(made, "green-tea")).toBeUndefined();
        expect(report.uploaded).toEqual([]);
        expect(report.decision).toBeUndefined();
        expect(report.issues.map(({ path }) => path)).toEqual(["green-tea.md"]);

        recover();
        await made.engine.sync();
        expect(await stored(made, "green-tea")).toBe("# Green tea\n");
        expect(await stored(made, "tea")).toBeUndefined();
        expect(made.vault.text("green-tea.md")).toBe("# Green tea\n");
      },
    );

    it("is not published, and says why", async () => {
      const { made } = await renamedAndEdited();

      expect(await made.engine.publish("green-tea.md")).toMatchObject({
        status: "unsent",
      });
      expect(await stored(made, "green-tea")).toBeUndefined();
    });
  });

  it("takes an open conflict along to the new name", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);
    synced.vault.setText("tea.md", "# Tea\n\nMine.\n");
    await synced.brain.write("note", "tea", "# Tea\n\nThe brain's.\n");
    await synced.engine.sync();
    expect(
      (await synced.engine.openConflicts()).map((one) => one.path),
    ).toEqual(["tea.md"]);

    await synced.vault.rename("tea.md", "green-tea.md");
    await synced.engine.sync();

    expect(
      (await synced.engine.openConflicts()).map((one) => one.path),
    ).toEqual(["green-tea.md"]);
  });

  it("is not paired when the files are empty, which says nothing of being the same", async () => {
    synced = await fresh();
    await synced.brain.write("note", "a", "");
    await connect(synced);

    await synced.vault.trash("a.md");
    synced.vault.setText("b.md", "");
    const report = await synced.engine.sync();

    expect(report.moved).toEqual([]);
  });
});

/**
 * A move made while a sync reads the vault: the folder was listed before
 * the move and read after it, so the sync sees the old file gone and never
 * saw the new one. The next sync, which the move itself starts, sees both.
 */
describe("a file moved while the vault is being read", () => {
  it("is left for the next sync, not held as a deletion, and then moved", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);
    const { vault } = synced;
    const listFiles = vault.listFiles.bind(vault);
    vault.listFiles = async (): Promise<string[]> => {
      const listed = await listFiles();
      vault.listFiles = listFiles;
      await vault.rename("tea.md", "green-tea.md");
      return listed;
    };

    const during = await synced.engine.sync();
    const after = await synced.engine.sync();

    expect(during.decision).toBeUndefined();
    expect(after.moved).toEqual([{ from: "tea.md", to: "green-tea.md" }]);
    expect(after.decision).toBeUndefined();
    expect(await stored(synced, "green-tea")).toContain("# Tea");
  });
});

describe("a file moved between being looked at and being read", () => {
  it("is left for the next sync too, the sync going on without it", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n");
    await connect(synced);
    // Changed since the sync recorded it, so the sync reads it.
    await synced.vault.write(
      "tea.md",
      new TextEncoder().encode("# Tea\n\nGreen.\n"),
    );
    await synced.engine.sync();
    const { vault } = synced;
    const stat = vault.stat.bind(vault);
    vault.stat = async (path): ReturnType<typeof stat> => {
      const found = await stat(path);
      if (path === "tea.md" && found) {
        vault.stat = stat;
        await vault.rename("tea.md", "green-tea.md");
      }
      return found;
    };
    await vault.write("tea.md", new TextEncoder().encode("# Tea\n\nGreen!\n"));

    const during = await synced.engine.sync();
    vault.stat = stat;

    expect(during.status).toBe("synced");
    expect(during.issues).toEqual([]);
    expect(during.decision).toBeUndefined();
  });
});

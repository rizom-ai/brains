import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import chokidar, { FSWatcher } from "chokidar";
import { createSilentLogger } from "@brains/test-utils";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import {
  FileWatcher,
  REMOVAL_BURST_DELAY_MS,
  shouldProcessPath,
} from "../src/lib/file-watcher";
import { deferred } from "@brains/utils/deferred";

const sha256 = (text: string): string =>
  createHash("sha256").update(text).digest("hex");

describe("shouldProcessPath", () => {
  const syncPath = "/data/brain";

  it("should process .md files in entity type directories", () => {
    expect(shouldProcessPath(`${syncPath}/post/hello.md`, syncPath)).toBe(true);
    expect(shouldProcessPath(`${syncPath}/link/ref.md`, syncPath)).toBe(true);
  });

  it("should process image files in image/ directory", () => {
    expect(shouldProcessPath(`${syncPath}/image/photo.png`, syncPath)).toBe(
      true,
    );
    expect(shouldProcessPath(`${syncPath}/image/banner.jpg`, syncPath)).toBe(
      true,
    );
  });

  it("watches PDFs, EPUBs and their sidecars only under document", () => {
    for (const name of ["report.pdf", "book.epub", "book.epub.meta.json"]) {
      expect(shouldProcessPath(`${syncPath}/document/${name}`, syncPath)).toBe(
        true,
      );
      expect(shouldProcessPath(`${syncPath}/post/${name}`, syncPath)).toBe(
        false,
      );
    }
    expect(
      shouldProcessPath(`${syncPath}/document/other.meta.json`, syncPath),
    ).toBe(false);
  });

  it("should reject files in underscore-prefixed directories", () => {
    expect(
      shouldProcessPath(`${syncPath}/_obsidian/templates/post.md`, syncPath),
    ).toBe(false);
    expect(
      shouldProcessPath(`${syncPath}/_obsidian/fileClasses/post.md`, syncPath),
    ).toBe(false);
    expect(
      shouldProcessPath(`${syncPath}/_config/something.md`, syncPath),
    ).toBe(false);
  });

  it("should reject non-md, non-image files", () => {
    expect(shouldProcessPath(`${syncPath}/post/data.json`, syncPath)).toBe(
      false,
    );
    expect(shouldProcessPath(`${syncPath}/post/notes.txt`, syncPath)).toBe(
      false,
    );
  });

  it("should reject image files outside image/ directory", () => {
    expect(shouldProcessPath(`${syncPath}/post/photo.png`, syncPath)).toBe(
      false,
    );
  });

  it("should process root-level .md files", () => {
    expect(shouldProcessPath(`${syncPath}/notes.md`, syncPath)).toBe(true);
  });
});

describe("FileWatcher lifecycle characterization", () => {
  let restoreWatch: (() => void) | undefined;

  afterEach(() => {
    restoreWatch?.();
    restoreWatch = undefined;
  });

  function installWatcher(fakeWatcher: FSWatcher): void {
    const watchSpy = spyOn(chokidar, "watch").mockReturnValue(fakeWatcher);
    restoreWatch = (): void => watchSpy.mockRestore();
  }

  async function startWatcher(
    watcher: FileWatcher,
    fakeWatcher: FSWatcher,
  ): Promise<void> {
    const starting = watcher.start();
    fakeWatcher.emit("ready");
    await starting;
  }

  it("ignores Chokidar's initial add events", async () => {
    const fakeWatcher = new FSWatcher();
    fakeWatcher.close = mock(() => Promise.resolve());
    const watchSpy = spyOn(chokidar, "watch").mockReturnValue(fakeWatcher);
    restoreWatch = (): void => watchSpy.mockRestore();
    const syncPath = "/tmp/file-watcher-initial";
    const watcher = new FileWatcher({
      syncPath,
      watchInterval: 100,
      logger: createSilentLogger("file-watcher-initial"),
    });

    await startWatcher(watcher, fakeWatcher);

    expect(watchSpy).toHaveBeenCalledWith(
      syncPath,
      expect.objectContaining({ ignoreInitial: true }),
    );
    await watcher.stop();
  });

  it("waits for Chokidar close to settle", async () => {
    const closeGate = deferred();
    const fakeWatcher = new FSWatcher();
    const close = mock((): Promise<void> => closeGate.promise);
    fakeWatcher.close = close;
    installWatcher(fakeWatcher);
    const watcher = new FileWatcher({
      syncPath: "/tmp/file-watcher-close",
      watchInterval: 100,
      logger: createSilentLogger("file-watcher-close"),
    });

    await startWatcher(watcher, fakeWatcher);
    const stopping = watcher.stop();

    expect(close).toHaveBeenCalledTimes(1);
    let stopSettled = false;
    void stopping.then(() => {
      stopSettled = true;
    });
    await Promise.resolve();
    expect(stopSettled).toBe(false);

    closeGate.resolve();
    await stopping;
    expect(stopSettled).toBe(true);
  });

  it("waits for an already-fired callback to settle", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const callbackStarted = deferred();
        const releaseCallback = deferred();
        const callbackFinished = deferred();
        const fakeWatcher = new FSWatcher();
        fakeWatcher.close = mock(() => Promise.resolve());
        installWatcher(fakeWatcher);
        const watcher = new FileWatcher({
          syncPath: "/tmp/file-watcher-callback",
          watchInterval: 100,
          logger: createSilentLogger("file-watcher-callback"),
          clock,
          onFileChange: async (): Promise<void> => {
            callbackStarted.resolve();
            await releaseCallback.promise;
            callbackFinished.resolve();
          },
        });

        yield* Effect.promise(() => startWatcher(watcher, fakeWatcher));
        fakeWatcher.emit("change", "/tmp/file-watcher-callback/note.md");
        yield* TestClock.adjust(500);
        yield* Effect.promise(() => callbackStarted.promise);

        const stopping = watcher.stop();
        let stopSettled = false;
        void stopping.then(() => {
          stopSettled = true;
        });
        yield* Effect.yieldNow;
        expect(stopSettled).toBe(false);

        releaseCallback.resolve();
        yield* Effect.promise(() => stopping);
        expect(stopSettled).toBe(true);
        yield* Effect.promise(() => callbackFinished.promise);
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("restarts the trailing batch delay after another file event", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const onFileChange = mock(async (): Promise<void> => {});
        const fakeWatcher = new FSWatcher();
        fakeWatcher.close = mock(() => Promise.resolve());
        installWatcher(fakeWatcher);
        const watcher = new FileWatcher({
          syncPath: "/tmp/file-watcher-trailing",
          watchInterval: 100,
          logger: createSilentLogger("file-watcher-trailing"),
          clock,
          onFileChange,
        });

        yield* Effect.promise(() => startWatcher(watcher, fakeWatcher));
        fakeWatcher.emit("change", "/tmp/file-watcher-trailing/one.md");
        yield* TestClock.adjust(400);
        fakeWatcher.emit("change", "/tmp/file-watcher-trailing/two.md");
        yield* TestClock.adjust(499);
        yield* Effect.yieldNow;
        expect(onFileChange).not.toHaveBeenCalled();

        yield* TestClock.adjust(1);
        yield* Effect.yieldNow;
        expect(onFileChange).toHaveBeenCalledTimes(2);
        yield* Effect.promise(() => watcher.stop());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("delivers a renamed file's removal together with its arrival", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const onFileChanges = mock(async (): Promise<void> => {});
        const fakeWatcher = new FSWatcher();
        fakeWatcher.close = mock(() => Promise.resolve());
        installWatcher(fakeWatcher);
        const syncPath = "/tmp/file-watcher-rename";
        const watcher = new FileWatcher({
          syncPath,
          watchInterval: 100,
          logger: createSilentLogger("file-watcher-rename"),
          clock,
          onFileChanges,
        });

        yield* Effect.promise(() => startWatcher(watcher, fakeWatcher));
        fakeWatcher.emit("unlink", `${syncPath}/old.md`);
        // The new name is reported once its write has settled.
        yield* TestClock.adjust(2_100);
        yield* Effect.yieldNow;
        expect(onFileChanges).not.toHaveBeenCalled();
        fakeWatcher.emit("add", `${syncPath}/new.md`);
        yield* TestClock.adjust(REMOVAL_BURST_DELAY_MS);
        yield* Effect.yieldNow;

        expect(onFileChanges).toHaveBeenCalledTimes(1);
        expect(onFileChanges).toHaveBeenCalledWith(
          new Map([
            [`${syncPath}/old.md`, "delete"],
            [`${syncPath}/new.md`, "add"],
          ]),
        );
        yield* Effect.promise(() => watcher.stop());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("delivers a burst through one batch callback", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const onFileChanges = mock(async (): Promise<void> => {});
        const fakeWatcher = new FSWatcher();
        fakeWatcher.close = mock(() => Promise.resolve());
        installWatcher(fakeWatcher);
        const syncPath = "/tmp/file-watcher-batch";
        const watcher = new FileWatcher({
          syncPath,
          watchInterval: 100,
          logger: createSilentLogger("file-watcher-batch"),
          clock,
          onFileChanges,
        });

        yield* Effect.promise(() => startWatcher(watcher, fakeWatcher));
        fakeWatcher.emit("change", `${syncPath}/one.md`);
        fakeWatcher.emit("add", `${syncPath}/two.md`);
        fakeWatcher.emit("change", `${syncPath}/document/report.pdf`);
        fakeWatcher.emit("change", `${syncPath}/document/report.pdf.meta.json`);
        fakeWatcher.emit("change", `${syncPath}/document/book.epub.meta.json`);
        fakeWatcher.emit("unlink", `${syncPath}/document/kept.pdf.meta.json`);
        fakeWatcher.emit("unlink", `${syncPath}/document/gone.pdf`);
        yield* TestClock.adjust(REMOVAL_BURST_DELAY_MS);
        yield* Effect.yieldNow;

        expect(onFileChanges).toHaveBeenCalledTimes(1);
        expect(onFileChanges).toHaveBeenCalledWith(
          new Map([
            [`${syncPath}/one.md`, "change"],
            [`${syncPath}/two.md`, "add"],
            [`${syncPath}/document/report.pdf`, "change"],
            [`${syncPath}/document/gone.pdf`, "delete"],
            [`${syncPath}/document/book.epub`, "change"],
          ]),
        );
        yield* Effect.promise(() => watcher.stop());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  /**
   * What reaches the import of the watcher's events for note.md, once an
   * export reported the bytes it left there. A change to other.md, which no
   * export wrote, rides along: it is always delivered.
   */
  async function deliveredAfterOwnWrite(scenario: {
    /** The bytes the export left, or null where it removed the file. */
    exported: string | null;
    /** What the file holds when its events arrive; null when it is gone. */
    onDisk: string | null;
    events: Array<"add" | "change" | "unlink">;
  }): Promise<Array<[string, string]>> {
    const syncPath = mkdtempSync(join(tmpdir(), "file-watcher-own-write-"));
    const notePath = join(syncPath, "note.md");
    const otherPath = join(syncPath, "other.md");
    const batches: Array<ReadonlyMap<string, string>> = [];
    try {
      await Effect.runPromise(
        Effect.gen(function* () {
          const clock = yield* TestClock.testClockWith(Effect.succeed);
          const fakeWatcher = new FSWatcher();
          fakeWatcher.close = mock(() => Promise.resolve());
          installWatcher(fakeWatcher);
          const watcher = new FileWatcher({
            syncPath,
            watchInterval: 100,
            logger: createSilentLogger("file-watcher-own-write"),
            clock,
            onFileChanges: async (changes): Promise<void> => {
              batches.push(changes);
            },
          });

          yield* Effect.promise(() => startWatcher(watcher, fakeWatcher));
          watcher.ignoreOwnWrite(
            notePath,
            scenario.exported === null ? null : sha256(scenario.exported),
          );
          if (scenario.onDisk !== null) {
            writeFileSync(notePath, scenario.onDisk);
          }
          writeFileSync(otherPath, "Someone's own file\n");
          scenario.events.forEach((event) => fakeWatcher.emit(event, notePath));
          fakeWatcher.emit("change", otherPath);
          yield* TestClock.adjust(REMOVAL_BURST_DELAY_MS);
          yield* Effect.yieldNow;
          // Stopping waits for the batch that is reading the files.
          yield* Effect.promise(() => watcher.stop());
        }).pipe(Effect.provide(TestClock.layer())),
      );
    } finally {
      rmSync(syncPath, { recursive: true, force: true });
    }
    expect(batches).toHaveLength(1);
    return [...(batches[0] ?? [])].map(([path, event]) => [
      relative(syncPath, path),
      event,
    ]);
  }

  it("drops the echo of a file an export wrote, however many events report it", async () => {
    expect(
      await deliveredAfterOwnWrite({
        exported: "As exported\n",
        onDisk: "As exported\n",
        events: ["add", "change", "change"],
      }),
    ).toEqual([["other.md", "change"]]);
  });

  it("delivers an edit saved over an export's write", async () => {
    expect(
      await deliveredAfterOwnWrite({
        exported: "As exported\n",
        onDisk: "As exported\nAnd a line typed in an editor\n",
        events: ["change"],
      }),
    ).toEqual([
      ["note.md", "change"],
      ["other.md", "change"],
    ]);
  });

  it("delivers the removal of a file an export wrote", async () => {
    expect(
      await deliveredAfterOwnWrite({
        exported: "As exported\n",
        onDisk: null,
        events: ["unlink"],
      }),
    ).toEqual([
      ["note.md", "delete"],
      ["other.md", "change"],
    ]);
  });

  it("drops the echo of a file an export removed", async () => {
    expect(
      await deliveredAfterOwnWrite({
        exported: null,
        onDisk: null,
        events: ["unlink"],
      }),
    ).toEqual([["other.md", "change"]]);
  });

  it("delivers a file put back where an export removed one", async () => {
    expect(
      await deliveredAfterOwnWrite({
        exported: null,
        onDisk: "Written again in an editor\n",
        events: ["unlink", "add"],
      }),
    ).toEqual([
      ["note.md", "add"],
      ["other.md", "change"],
    ]);
  });

  async function pulledBurst(
    matchesHead: (paths: string[]) => Promise<string[]>,
  ): Promise<ReturnType<typeof mock>> {
    const onFileChanges = mock(async (): Promise<void> => {});
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const fakeWatcher = new FSWatcher();
        fakeWatcher.close = mock(() => Promise.resolve());
        installWatcher(fakeWatcher);
        const syncPath = "/tmp/file-watcher-pulled";
        const watcher = new FileWatcher({
          syncPath,
          watchInterval: 100,
          logger: createSilentLogger("file-watcher-pulled"),
          clock,
          onFileChanges,
        });

        yield* Effect.promise(() => startWatcher(watcher, fakeWatcher));
        watcher.ignorePulledPaths(["pulled.md", "removed.md"], matchesHead);
        // A polling watcher reports a pull late, once per rewrite step.
        yield* TestClock.adjust(60_000);
        fakeWatcher.emit("unlink", `${syncPath}/pulled.md`);
        fakeWatcher.emit("add", `${syncPath}/pulled.md`);
        fakeWatcher.emit("unlink", `${syncPath}/removed.md`);
        fakeWatcher.emit("change", `${syncPath}/local.md`);
        yield* TestClock.adjust(REMOVAL_BURST_DELAY_MS);
        yield* Effect.yieldNow;
        yield* Effect.promise(() => watcher.stop());
      }).pipe(Effect.provide(TestClock.layer())),
    );
    return onFileChanges;
  }

  it("ignores a pull's changes and removals, however late, while they match HEAD", async () => {
    const onFileChanges = await pulledBurst(async (paths) => paths);

    expect(onFileChanges).toHaveBeenCalledTimes(1);
    expect(onFileChanges).toHaveBeenCalledWith(
      new Map([["/tmp/file-watcher-pulled/local.md", "change"]]),
    );
  });

  it("delivers an edit to a pulled path that no longer matches HEAD", async () => {
    const onFileChanges = await pulledBurst(async () => ["removed.md"]);

    expect(onFileChanges).toHaveBeenCalledWith(
      new Map([
        ["/tmp/file-watcher-pulled/pulled.md", "add"],
        ["/tmp/file-watcher-pulled/local.md", "change"],
      ]),
    );
  });

  it("delivers a pull's paths when HEAD cannot be read", async () => {
    const onFileChanges = await pulledBurst(async () => {
      throw new Error("broker unavailable");
    });

    expect(onFileChanges).toHaveBeenCalledWith(
      new Map([
        ["/tmp/file-watcher-pulled/pulled.md", "add"],
        ["/tmp/file-watcher-pulled/removed.md", "delete"],
        ["/tmp/file-watcher-pulled/local.md", "change"],
      ]),
    );
  });

  it("interrupts a pending batch delay during stop", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const onFileChange = mock(async (): Promise<void> => {});
        const fakeWatcher = new FSWatcher();
        fakeWatcher.close = mock(() => Promise.resolve());
        installWatcher(fakeWatcher);
        const watcher = new FileWatcher({
          syncPath: "/tmp/file-watcher-pending",
          watchInterval: 100,
          logger: createSilentLogger("file-watcher-pending"),
          clock,
          onFileChange,
        });

        yield* Effect.promise(() => startWatcher(watcher, fakeWatcher));
        fakeWatcher.emit("change", "/tmp/file-watcher-pending/note.md");
        yield* TestClock.adjust(499);
        expect(onFileChange).not.toHaveBeenCalled();

        yield* Effect.promise(() => watcher.stop());
        yield* TestClock.adjust(1);
        yield* Effect.yieldNow;
        expect(onFileChange).not.toHaveBeenCalled();
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });
});

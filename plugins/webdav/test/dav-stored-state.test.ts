import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { runtimeStateMountBases } from "../src/dav-mounts";
import { doc, drive, type As, type Drive } from "./drive";
import { fakeBrain, type FakeBrain } from "./fake-brain";
import { entity } from "./fake-reader";

const laptop: As = { user: "laptop" };
const desktop: As = { user: "desktop" };
const NEW = "/dav/titled/new.md";

/** The drive over the store a running brain keeps its mounts' versions in. */
describe("the versions mounts hold, in runtime state", () => {
  let folder: string;
  let state: RuntimeStateService;
  let brain: FakeBrain;
  let dav: Drive;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "brains-webdav-state-"));
    const url = `file:${join(folder, "runtime-state.db")}`;
    await migrateRuntimeState({ url });
    state = RuntimeStateService.createFresh({ url });
    brain = fakeBrain(
      [entity("titled", "old", { content: doc("Old") })],
      ["note", "titled"],
    );
    brain.options.mounts = runtimeStateMountBases(
      state,
      () => 1_800_000_000_000,
    );
    dav = drive(brain);
  });

  afterEach(async () => {
    state.close();
    await rm(folder, { recursive: true, force: true });
  });

  const stored = (): string | undefined =>
    brain.entities.find(({ id }) => id === "new")?.content;

  it("takes a new empty file of a type that cannot be empty, and then its text", async () => {
    expect((await dav("PUT", NEW, { body: "" })).status).toBe(201);
    expect((await dav("PUT", NEW, { body: doc("Mine") })).status).toBe(201);
    expect(stored()).toBe(doc("Mine"));
  });

  it("keeps the text as a conflict when somebody else made the file meanwhile", async () => {
    await dav("PUT", NEW, { as: laptop, body: "" });
    await dav("PUT", NEW, { as: desktop, body: doc("Theirs") });

    const late = { as: laptop, body: doc("Mine") };
    expect((await dav("PUT", NEW, late)).status).toBe(204);
    // Sent again, it is the same conflict.
    expect((await dav("PUT", NEW, late)).status).toBe(204);

    expect(stored()).toBe(doc("Theirs"));
    expect(brain.conflicts).toHaveLength(1);
    expect(brain.conflicts[0]?.base).toBeUndefined();
  });

  it("knows the version a file was read at", async () => {
    await dav("GET", "/dav/titled/old.md", { as: laptop });
    await dav("GET", "/dav/titled/old.md", { as: desktop });
    await dav("PUT", "/dav/titled/old.md", { as: desktop, body: doc("New") });

    await dav("PUT", "/dav/titled/old.md", { as: laptop, body: doc("Mine") });

    expect(brain.conflicts).toHaveLength(1);
    expect(brain.conflicts[0]?.base).toBe("hash-titled-old");
  });
});

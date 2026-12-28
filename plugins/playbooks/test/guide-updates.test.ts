import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import { playbookSeedContract } from "@brains/contracts";
import {
  createPluginHarness,
  createServicePluginContext,
  createTempDataDir,
} from "@brains/plugins/test";
import { createPlaybookRun, guideFingerprint, playbookRunSchema } from "../src";
import shippedReviews from "../content/shipped-guides.json";
import { createPlaybooksPlugins } from "./playbooks-plugins";

/**
 * A package's newer guide reaches a brain that already has the guide, as
 * long as nobody made it their own: the stored text is still a version the
 * package shipped.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const guide = (purpose: string): string => `---
title: Bundled Guide
description: Pick what deserves attention today and what can safely wait for another day.
---

${purpose}

## Welcome

Say hello.
`;
const earlier = guide("Guide a first step.");
const current = guide("Guide a first step, and ask what matters.");

/** Every version the package shipped, the current one last. */
const shipped = [earlier, current].map(
  (markdown) => guideFingerprint(markdown) ?? "unreadable",
);

/** The fields every stored guide has, whatever its file states. */
const defaults = {
  status: "active",
  audience: "admin",
  completionMode: "agent-confirmed",
};

type Harness = ReturnType<typeof createPluginHarness>;

async function installPlaybooks(): Promise<Harness> {
  const harness = createPluginHarness({
    dataDir: await createTempDataDir("brains-guide-updates-"),
  });
  harness.getMockShell().registerPlugin({
    id: "unified-inbox",
    type: "service",
    packageName: "@brains/unified-inbox",
    version: "1.0.0",
    register: async () => ({
      tools: [],
      resources: [],
      commands: [],
      handlers: [],
    }),
  });
  for (const plugin of createPlaybooksPlugins()) {
    await harness.installPlugin(plugin);
  }
  return harness;
}

function seed(
  harness: Harness,
  markdown: string,
  versions: string[] = shipped,
): Promise<unknown> {
  return createServicePluginContext(
    harness.getMockShell(),
    "onboarding",
  ).messaging.request(playbookSeedContract, {
    id: "bundled-guide",
    markdown,
    shipped: versions,
  });
}

const answered = (created: boolean, updated: boolean): unknown => ({
  status: "answered",
  data: { created, updated },
});

async function stored(
  harness: Harness,
  id = "bundled-guide",
): Promise<{ content: string; contentHash: string; visibility: string }> {
  const record = await harness.getEntityService().getEntity({
    entityType: "playbook",
    id,
    visibilityScope: "restricted",
    // As stored: a declared type reads back its body alone.
    source: true,
  });
  if (!record) throw new Error(`No stored guide ${id}`);
  return record;
}

function store(harness: Harness, content: string, visibility = "public"): void {
  harness.addEntities([
    {
      id: "bundled-guide",
      entityType: "playbook",
      content,
      metadata: { title: "Bundled Guide", ...defaults },
      visibility: visibility === "restricted" ? "restricted" : "public",
    },
  ]);
}

async function startRun(harness: Harness, updatedAt: Date): Promise<void> {
  const run = createPlaybookRun({
    playbookId: "bundled-guide",
    playbookVersion: (await stored(harness)).contentHash,
    initialState: "welcome",
  });
  await harness
    .getMockShell()
    .getRuntimeState()
    .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema })
    .set(run.id, { ...run, updatedAt: updatedAt.toISOString() });
}

describe("a newer version of a bundled guide", () => {
  it("replaces the one the brain was given", async () => {
    const harness = await installPlaybooks();
    expect(await seed(harness, earlier)).toEqual(answered(true, false));

    expect(await seed(harness, current)).toEqual(answered(false, true));
    expect((await stored(harness)).content).toContain("ask what matters");
    // Once it is current, a start writes nothing.
    expect(await seed(harness, current)).toEqual(answered(false, false));
  });

  it("leaves a guide someone edited", async () => {
    const harness = await installPlaybooks();
    const edited = earlier.replace("Say hello.", "Say hello to Mina.");
    store(harness, edited);

    expect(await seed(harness, current)).toEqual(answered(false, false));
    expect((await stored(harness)).content).toBe(edited);
  });

  it("leaves a guide with a field someone set", async () => {
    const harness = await installPlaybooks();
    const paused = earlier.replace(
      "title: Bundled Guide",
      "title: Bundled Guide\nstatus: archived",
    );
    store(harness, paused);

    expect(await seed(harness, current)).toEqual(answered(false, false));
    expect((await stored(harness)).content).toBe(paused);
  });

  it("keeps who may see it", async () => {
    const harness = await installPlaybooks();
    store(harness, earlier, "restricted");

    expect(await seed(harness, current)).toEqual(answered(false, true));
    expect(await stored(harness)).toMatchObject({
      visibility: "restricted",
      content: expect.stringContaining("ask what matters"),
    });
  });

  it("waits while someone is partway through, not for a run long left", async () => {
    const harness = await installPlaybooks();
    await seed(harness, earlier);
    await startRun(harness, new Date(Date.now() - 8 * DAY_MS));
    await startRun(harness, new Date(Date.now() - DAY_MS));
    expect(await seed(harness, current)).toEqual(answered(false, false));

    const left = await installPlaybooks();
    await seed(left, earlier);
    await startRun(left, new Date(Date.now() - 8 * DAY_MS));
    expect(await seed(left, current)).toEqual(answered(false, true));
  });
});

describe("the bundled reviews", () => {
  it.each(Object.entries(shippedReviews))(
    "records the current %s among its shipped versions",
    async (id, versions) => {
      const markdown = await readFile(
        join(import.meta.dir, "..", "content", "playbook", `${id}.md`),
        "utf8",
      );
      // Changed the guide? Add this fingerprint to content/shipped-guides.json,
      // and leave the earlier ones: they are what brains still have.
      expect(versions.at(-1)).toBe(guideFingerprint(markdown) ?? "unreadable");
    },
  );

  // The Inbox review as an existing brain's files hold it: an earlier
  // version, its layout changed by the sync.
  it("bring an existing brain's untouched review up to date at its next start", async () => {
    const harness = await installPlaybooks();
    const synced = await readFile(
      join(import.meta.dir, "fixtures", "inbox-review-as-synced.txt"),
      "utf8",
    );
    harness.addEntities([
      {
        id: "inbox-review",
        entityType: "playbook",
        content: synced,
        metadata: { title: "Inbox review", ...defaults },
        visibility: "public",
      },
    ]);

    await harness.sendMessage(
      SYSTEM_CHANNELS.startupContentSettled,
      {},
      "shell",
      true,
    );

    const { content } = await stored(harness, "inbox-review");
    expect(content).not.toBe(synced);
    expect(guideFingerprint(content)).toBe(
      shippedReviews["inbox-review"].at(-1),
    );
  });
});

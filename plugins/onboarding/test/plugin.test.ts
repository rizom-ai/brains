import { createTempDataDir } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  createPlaybooksPackage,
  guideFingerprint,
  parsePlaybookBody,
} from "@brains/playbooks";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import shippedGuides from "../content/shipped-guides.json";
import onboardingPackage from "../src";
import { onboardingPlugin } from "./onboarding-plugin";

/** The `playbooks:lifecycle-starters` answer, as the plugin builds it. */
const startersAnswerSchema = z.object({ starters: z.array(z.unknown()) });

async function tempStorageDir(): Promise<string> {
  return createTempDataDir("brains-onboarding-");
}

/** The shell announces settled startup content once the import is in place. */
async function settleStartupContent(
  harness: ReturnType<typeof createPluginHarness>,
): Promise<void> {
  // Like shell boot, notify every seed contributor, not just the first.
  await harness.sendMessage(
    SYSTEM_CHANNELS.startupContentSettled,
    { timestamp: new Date().toISOString() },
    "shell",
    true,
  );
}

async function installHarness(): Promise<
  ReturnType<typeof createPluginHarness>
> {
  const harness = createPluginHarness({ dataDir: await tempStorageDir() });
  // The playbooks package as the canonical brain composes it: the playbook
  // type, then the service.
  for (const plugin of instantiatePluginPackageDefinition(
    createPlaybooksPackage(),
    {},
    { name: "@brains/playbooks", version: "0.0.0-test" },
    { pluginId: "playbooks" },
  )) {
    await harness.installPlugin(plugin);
  }
  return harness;
}

describe("onboarding", () => {
  it("default-exports its service package definition", () => {
    expect(onboardingPackage).toMatchObject({
      kind: "rizom-plugin-package",
      family: "service",
      id: "onboarding",
    });
  });

  it("registers under the plugin id its class had, after the playbook plugins", async () => {
    const harness = await installHarness();
    const plugin = onboardingPlugin({ enabled: true });
    const capabilities = await harness.installPlugin(plugin);

    expect([plugin.id, plugin.type, plugin.packageName]).toEqual([
      "onboarding",
      "service",
      "@brains/onboarding",
    ]);
    expect(plugin.dependencies).toEqual(["playbook", "playbooks"]);
    expect(capabilities.tools).toEqual([]);
    expect(capabilities.resources).toEqual([]);
  });

  it("refuses an unknown config key", () => {
    // The config is strict, as the class's was.
    const config = { enabled: true, extra: 1 };
    expect(() => onboardingPlugin(config)).toThrow(/extra/);
  });

  it("does nothing when disabled", async () => {
    const harness = await installHarness();
    const plugin = onboardingPlugin({});
    await harness.installPlugin(plugin);
    await plugin.ready?.();
    await settleStartupContent(harness);

    const setup = await harness.getEntityService().getEntity({
      entityType: "playbook",
      id: "onboarding",
      visibilityScope: "restricted",
    });
    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(setup).toBeNull();
    expect(response.starters).toEqual([]);
  });

  it("seeds bundled onboarding playbooks once startup content has settled", async () => {
    const harness = await installHarness();
    const plugin = onboardingPlugin({ enabled: true });
    await harness.installPlugin(plugin);
    await plugin.ready?.();

    const entityService = harness.getEntityService();
    expect(
      await entityService.getEntity({
        entityType: "playbook",
        id: "onboarding",
        visibilityScope: "restricted",
      }),
    ).toBeNull();

    await settleStartupContent(harness);
    const setup = await entityService.getEntity({
      entityType: "playbook",
      id: "onboarding",
      visibilityScope: "restricted",
    });
    expect(setup?.metadata).toMatchObject({
      title: "Welcome to your brain",
      trigger: "first-admin-web-chat",
      lifecycle: "onboarding",
    });
    const guide = parsePlaybookBody(setup?.content ?? "");
    expect(guide.states).toMatchObject([
      { id: "capture-an-idea", provenBy: ["created:note:*", "created:link:*"] },
      { id: "make-it-useful", provenBy: ["reply"] },
      {
        id: "personalize",
        provenBy: ["updated:anchor-profile:*"],
        transitions: [
          { event: "NEXT", target: "finish" },
          { event: "SKIP", operatorAction: true, target: "finish" },
        ],
      },
      { id: "finish", transitions: [] },
    ]);
    expect(guide.states[0]?.prompt).toContain("rough idea");
    // Someone without an idea is offered one, and saving it waits for a yes.
    expect(guide.states[0]?.prompt).toContain("I can suggest one");
    const capture = guide.states[0]?.instructions ?? [];
    expect(capture.join(" ")).toContain("Save nothing in that reply");
    // Its own instruction: without it a name alone got a greeting and no more.
    expect(
      capture.find((line) => line.includes("greet them by name")),
    ).toStartWith("If they only say who they are");
    const useful = guide.states[1]?.instructions ?? [];
    expect(useful.join(" ")).toContain("Retrieve the saved item");
    // The optional question is its own instruction: folded into the one
    // about the result, it went missing from about a third of the replies.
    expect(
      useful.find((line) => line.includes("remember one preference")),
    ).toStartWith("End that same reply");
    expect(guide.states[3]?.instructions.join(" ")).toContain(
      "one question they can ask in any new chat",
    );
  });

  it("does not overwrite existing onboarding playbooks", async () => {
    const harness = await installHarness();
    // A playbook the owner rewrote: still one the playbook type can read.
    const bundled = await readFile(
      join(import.meta.dir, "..", "content", "playbook", "onboarding.md"),
      "utf8",
    );
    const existingContent = bundled.replace(
      "title: Welcome to your brain",
      "title: Custom Onboarding",
    );
    expect(existingContent).not.toBe(bundled);
    harness.addEntities([
      {
        id: "onboarding",
        entityType: "playbook",
        content: existingContent,
        metadata: { title: "Custom Onboarding" },
        visibility: "public",
      },
    ]);

    const plugin = onboardingPlugin({ enabled: true });
    await harness.installPlugin(plugin);
    await plugin.ready?.();
    await settleStartupContent(harness);

    const setup = await harness.getEntityService().getEntity({
      entityType: "playbook",
      id: "onboarding",
      visibilityScope: "restricted",
      // As stored: a declared type reads back its body alone.
      source: true,
    });

    expect(setup?.content).toBe(existingContent);
    expect(setup?.metadata).toMatchObject({ title: "Custom Onboarding" });
  });

  it("brings an earlier onboarding nobody edited up to date", async () => {
    const harness = await installHarness();
    const earlier = await readFile(
      join(import.meta.dir, "fixtures", "onboarding-earlier.txt"),
      "utf8",
    );
    harness.addEntities([
      {
        id: "onboarding",
        entityType: "playbook",
        content: earlier,
        metadata: {
          title: "Welcome to your brain",
          status: "active",
          audience: "admin",
          completionMode: "agent-confirmed",
        },
      },
    ]);
    await harness.installPlugin(onboardingPlugin({ enabled: true }));
    await settleStartupContent(harness);

    const setup = await harness.getEntityService().getEntity({
      entityType: "playbook",
      id: "onboarding",
      visibilityScope: "restricted",
      source: true,
    });
    expect(guideFingerprint(setup?.content ?? "")).toBe(
      shippedGuides.onboarding.at(-1),
    );
  });

  it("records the current onboarding among its shipped versions", async () => {
    const bundled = await readFile(
      join(import.meta.dir, "..", "content", "playbook", "onboarding.md"),
      "utf8",
    );
    // Changed the guide? Add this fingerprint to content/shipped-guides.json,
    // and leave the earlier ones: they are what brains still have.
    expect(shippedGuides.onboarding.at(-1)).toBe(
      guideFingerprint(bundled) ?? "unreadable",
    );
  });

  it("registers the first web-chat onboarding starter", async () => {
    const harness = await installHarness();
    const plugin = onboardingPlugin({ enabled: true });
    await harness.installPlugin(plugin);
    await plugin.ready?.();
    await settleStartupContent(harness);

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toEqual([
      {
        id: "onboarding",
        title: "Try it with one idea",
        description: "Save a thought and turn it into something you can use.",
        playbookId: "onboarding",
        lifecycle: "onboarding",
        starterPrompt: "Start playbook onboarding.",
      },
    ]);
  });
});

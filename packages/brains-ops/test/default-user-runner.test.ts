import { describe, expect, it } from "bun:test";
import { fromYaml } from "@brains/utils/yaml";

import { createDefaultUserRunner } from "../src/default-user-runner";
import type { ResolvedUser } from "../src/load-registry";

const baseUser: ResolvedUser = {
  anchorProfile: {
    name: "Rizom Work",
  },
  brainVersion: "0.2.0-alpha.136",
  bundleContract: "capability-bundles-v1",
  cohort: "sites",
  contentRepo: "rizom-ai/rizom-ai-content",
  deployStatus: "unknown",
  discordEnabled: false,
  dnsStatus: "unknown",
  domain: "rizom.ai",
  effectiveOpenaiApiKey: "OPENAI_API_KEY",
  effectiveGitSyncToken: "GIT_SYNC_TOKEN",
  handle: "rizom-ai",
  mcpStatus: "unknown",
  bundles: [
    "core",
    "media",
    "automation",
    "web",
    "chat",
    "site",
    "publishing",
    "federation",
  ],
  add: ["docs"],
  remove: [],
  serverStatus: "unknown",
  siteOverride: {
    package: "@rizom/site-rizom-ai",
    version: "0.2.0-alpha.136",
    theme: "@brains/theme-rizom",
  },
  snapshotStatus: "missing",
};

describe("createDefaultUserRunner", () => {
  it("renders site package refs while keeping site version out of brain.yaml", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner(baseUser);

    expect(result.brainYaml).toContain("brain: brain");
    expect(result.brainYaml).toContain("bundleContract: capability-bundles-v1");
    expect(result.brainYaml).toContain("kind: professional");
    expect(result.brainYaml).toContain(
      "bundles:\n  - core\n  - media\n  - automation\n  - web\n  - chat\n  - site\n  - publishing\n  - federation",
    );
    expect(result.brainYaml).toContain(`add:\n  - docs`);
    expect(fromYaml(result.brainYaml ?? "")).toMatchObject({
      site: {
        package: "@rizom/site-rizom-ai",
        theme: "@brains/theme-rizom",
      },
    });
    expect(result.brainYaml).not.toContain("0.2.0-alpha.136");
    expect(fromYaml(result.brainYaml ?? "")).toMatchObject({
      plugins: {
        "directory-sync": { git: { repo: "rizom-ai/rizom-ai-content" } },
      },
    });
    expect(result.envFile).toContain("CONTENT_REPO=rizom-ai/rizom-ai-content");
    // The image the instance runs, named by its Brain version and its own
    // site pins, so a site pin change is a changed config and deploys.
    expect(result.envFile).toMatch(
      /^IMAGE_TAG=brain-[^\n]+--rizom-site-rizom-ai-[^\n]+$/m,
    );
    expect(result.contentRepoFiles?.[0]?.content).not.toContain("kind:");
  });

  it("gives a user without a content repo no Git remote and nothing to seed", async () => {
    const { contentRepo: _repo, ...user } = baseUser;

    const result = await createDefaultUserRunner("rizom-ai")(user);

    expect(fromYaml(result.brainYaml ?? "")).not.toHaveProperty([
      "plugins",
      "directory-sync",
    ]);
    expect(result.brainYaml).not.toContain("GIT_SYNC_TOKEN");
    expect(result.envFile).not.toContain("CONTENT_REPO");
    expect(result.contentRepoFiles).toEqual([]);
  });

  it("renders the user's shared conversation spaces", async () => {
    const runner = createDefaultUserRunner("rizom-team");

    const result = await runner({
      ...baseUser,
      spaces: ["discord:1466324999475429386"],
    });

    expect(fromYaml(result.brainYaml ?? "")).toMatchObject({
      spaces: ["discord:1466324999475429386"],
    });
  });

  it("renders no spaces when the user names none", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner(baseUser);

    expect(fromYaml(result.brainYaml ?? "")).not.toHaveProperty("spaces");
  });

  it("renders the composition profile kind from the user override", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner({ ...baseUser, profileKind: "organization" });

    expect(result.brainYaml).toContain("kind: organization");
    expect(result.brainYaml).not.toContain("kind: professional");
  });

  it("renders the auth anchor kind from the user override", async () => {
    const runner = createDefaultUserRunner("thefourth");

    const result = await runner({
      ...baseUser,
      profileKind: "organization",
      anchorKind: "organization",
    });

    expect(fromYaml(result.brainYaml ?? "")).toMatchObject({
      anchor: "organization",
    });
  });

  it("leaves the auth anchor kind to the runtime default when unset", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner({ ...baseUser, profileKind: "organization" });

    expect(fromYaml(result.brainYaml ?? "")).not.toHaveProperty("anchor");
  });

  it("renders the embedding model a user opts into", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const local = await runner({
      ...baseUser,
      embeddingModel: "local:embeddinggemma-2:270m",
    });
    const standard = await runner(baseUser);

    expect(fromYaml(local.brainYaml ?? "")).toHaveProperty(
      "embeddingModel",
      "local:embeddinggemma-2:270m",
    );
    expect(fromYaml(standard.brainYaml ?? "")).not.toHaveProperty(
      "embeddingModel",
    );
  });

  it("renders a hermetic directory-sync performance posture", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner({
      ...baseUser,
      embeddingEnabled: false,
      topicExtractionEnabled: false,
      skillDerivationEnabled: false,
      swotDerivationEnabled: false,
    });

    expect(result.brainYaml).toContain("embedding:\n  enabled: false");
    expect(result.brainYaml).toContain(
      "  topics:\n    enableAutoExtraction: false",
    );
    expect(result.brainYaml).toContain(
      "  agents:\n    enableSkillDerivation: false",
    );
    expect(result.brainYaml).toContain(
      "  assessment:\n    enableSwotDerivation: false",
    );
  });

  it("renders the atproto block with the owner's account DID for handle verification", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner({
      ...baseUser,
      atproto: {
        identifier: "did:plc:oehciuqunzskplljt3qnnncw",
        accountDid: "did:plc:oehciuqunzskplljt3qnnncw",
        lexiconAuthority: true,
      },
    });

    expect(fromYaml(result.brainYaml ?? "")).toMatchObject({
      plugins: {
        atproto: {
          identifier: "did:plc:oehciuqunzskplljt3qnnncw",
          accountDid: "did:plc:oehciuqunzskplljt3qnnncw",
          lexiconAuthority: true,
          appPassword: "${ATPROTO_APP_PASSWORD}",
        },
      },
    });
  });

  it("renders the atproto block without accountDid when not configured", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner({
      ...baseUser,
      atproto: { identifier: "rizom.bsky.social" },
    });

    expect(fromYaml(result.brainYaml ?? "")).toMatchObject({
      plugins: {
        atproto: {
          identifier: "rizom.bsky.social",
          appPassword: "${ATPROTO_APP_PASSWORD}",
        },
      },
    });
    expect(result.brainYaml).not.toContain("accountDid");
    expect(result.brainYaml).not.toContain("lexiconAuthority");
  });

  it("renders an opt-in Jetstream canary block", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner({
      ...baseUser,
      atproto: {
        identifier: "rizom.bsky.social",
        jetstream: {
          enabled: true,
          queueLimit: 64,
          concurrency: 2,
        },
      },
    });

    expect(result.brainYaml).toContain(
      "    jetstream:\n" +
        "      concurrency: 2\n" +
        "      enabled: true\n" +
        "      queueLimit: 64",
    );
  });

  it("preserves an explicit false lexicon authority setting", async () => {
    const runner = createDefaultUserRunner("rizom-ai");

    const result = await runner({
      ...baseUser,
      atproto: {
        identifier: "rizom.bsky.social",
        lexiconAuthority: false,
      },
    });

    expect(result.brainYaml).toContain("    lexiconAuthority: false");
  });
});

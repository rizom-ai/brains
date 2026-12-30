import { describe, expect, spyOn, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  brainCharacterBodySchema,
  parseMarkdownWithFrontmatter,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import {
  STARTER_ALIAS_REGISTER,
  buildStarterCharacterBrief,
  deriveStarterIdentity,
  generatedStarterCharacterSchema,
  resolveStarterIdentityIdentifier,
  type GeneratedStarterCharacter,
  type ProfileConfigInput,
} from "../src";
import { installProfile } from "./profile-plugin";
import {
  isLegacyAnchorProfileContent,
  isLegacyBrainCharacterContent,
} from "../src/starter-identity";

const rawFrontmatterSchema = z.record(z.string(), z.unknown());

function createHarness(
  domain: string = "notes.example.com",
  profileKind?: string,
): ReturnType<typeof createPluginHarness> {
  return createPluginHarness({
    dataDir: `/tmp/test-starter-identity-${randomUUID()}`,
    domain,
    ...(profileKind && { profileKind }),
  });
}

const generatedCharacter: GeneratedStarterCharacter = {
  role: "Connected knowledge operator",
  purpose:
    "Connect available knowledge into grounded material that people can use.",
  values: ["source fidelity", "clear context", "useful synthesis"],
};

interface TestProfileOptions {
  config?: ProfileConfigInput;
  character?: GeneratedStarterCharacter;
  onGenerate?: (prompt: string) => void;
  generateCharacter?: () => Promise<GeneratedStarterCharacter>;
}

/**
 * Profile on the harness, with the brain's AI answering the starter
 * character: the mock shell's structured answer, which the plugin's AI
 * asks, as the real one would be asked.
 */
async function installTestProfile(
  harness: ReturnType<typeof createHarness>,
  options: TestProfileOptions = {},
): Promise<void> {
  harness.getMockShell().generateObject = async <T>(
    prompt: string,
    schema: { parse(value: unknown): T },
  ): Promise<{ object: T }> => {
    options.onGenerate?.(prompt);
    const character = options.generateCharacter
      ? await options.generateCharacter()
      : (options.character ?? generatedCharacter);
    return { object: schema.parse(character) };
  };
  await installProfile(harness, options.config);
}

/** Startup content has settled (shell defaults exist) and the shell is ready. */
async function signalShellReady(
  harness: ReturnType<typeof createHarness>,
): Promise<void> {
  await harness.finalizeRegistration();
  await harness.sendMessage("system:startup-content:settled", {}, "shell");
  await harness.sendMessage("system:shell:ready", {}, "shell");
}

const currentLegacyBrain = `---
name: Brain
role: Knowledge assistant
purpose: Help organize, understand, and retrieve information from your knowledge base
values:
  - clarity
  - accuracy
  - helpfulness
---
`;

const personalLegacyBrain = `---
name: Personal Brain
role: Personal knowledge assistant
purpose: Help organize, understand, and retrieve information from your personal knowledge base
values:
  - clarity
  - accuracy
  - helpfulness
---
`;

const legacyAnchor = `---
name: Unknown
kind: person
---
`;

describe("starter identity derivation", () => {
  test("is deterministic for the same canonical domain", () => {
    const first = deriveStarterIdentity("domain:notes.example.com");
    const second = deriveStarterIdentity("domain:notes.example.com");

    expect(second).toEqual(first);
  });

  test("does not couple alias derivation to profile classification", () => {
    expect(deriveStarterIdentity("domain:notes.example.com")).toEqual({
      name: expect.any(String),
    });
  });

  test("keeps unsafe classic-generator terms out of the local register", () => {
    const terms = [
      ...STARTER_ALIAS_REGISTER.first,
      ...STARTER_ALIAS_REGISTER.second,
    ].map((term) => term.toLowerCase());
    const prohibited = [
      "assassin",
      "bastard",
      "criminal",
      "destroyer",
      "drunken",
      "killah",
      "violent",
      "vulgar",
    ];

    expect(terms.filter((term) => prohibited.includes(term))).toEqual([]);
  });

  test("normalizes the canonical domain and equivalent did:web spelling", () => {
    expect(
      resolveStarterIdentityIdentifier({
        domain: "https://Notes.Example.com/anything",
      }),
    ).toBe("domain:notes.example.com");
    expect(
      resolveStarterIdentityIdentifier({
        didWeb: "did:web:Notes.Example.com",
      }),
    ).toBe("domain:notes.example.com");
    expect(
      resolveStarterIdentityIdentifier({ didWeb: "did:plc:account" }),
    ).toBeNull();
    expect(
      resolveStarterIdentityIdentifier({
        didWeb: "did:web:notes.example.com:brain",
      }),
    ).toBeNull();
  });
});

describe("starter character generation", () => {
  test("validates concise structured character fields", () => {
    expect(generatedStarterCharacterSchema.parse(generatedCharacter)).toEqual(
      generatedCharacter,
    );
    expect(
      generatedStarterCharacterSchema.safeParse({
        ...generatedCharacter,
        values: ["clear context", "clear context", "source fidelity"],
      }).success,
    ).toBe(false);
    expect(
      generatedStarterCharacterSchema.safeParse({
        ...generatedCharacter,
        role: "Agent",
      }).success,
    ).toBe(false);
  });

  test("builds a bounded factual brief without markdown bodies", async () => {
    const harness = createHarness();
    const longTitle = `Signal ${"x".repeat(220)}`;
    harness.addEntities([
      {
        id: "anchor-profile",
        entityType: "anchor-profile",
        content:
          "---\nname: Example Team\nkind: team\npurpose: Share reliable context\n---\nPRIVATE ANCHOR BODY",
        metadata: {},
      },
      {
        id: "style-guide",
        entityType: "style-guide",
        content:
          "---\nname: House style\nmessaging:\n  positioning: Evidence before assertion\nvoice:\n  traits:\n    - direct\n---\nPRIVATE STYLE BODY",
        metadata: {},
      },
      ...Array.from({ length: 16 }, (_, index) => ({
        id: `topic-${index}`,
        entityType: "topic",
        content: `---\ntitle: ${index === 0 ? longTitle : `Topic ${index}`}\nsummary: Useful topic ${index}\n---\nPRIVATE CONTENT BODY ${index}`,
        metadata: {},
      })),
    ]);

    const anchorEntity = await harness.getEntityService().getEntity({
      entityType: "anchor-profile",
      id: "anchor-profile",
      visibilityScope: "restricted",
    });
    const brief = await buildStarterCharacterBrief({
      entityService: harness.getEntityService(),
      profileKind: "team",
      profileCategory: "team",
      anchorEntity,
      includeAnchor: true,
    });
    const serialized = JSON.stringify(brief);

    expect(brief.capabilities).toContainEqual({
      entityType: "topic",
      count: 16,
    });
    expect(brief.contentSignals).toHaveLength(12);
    expect(brief.contentSignals.every(({ label }) => label.length <= 160)).toBe(
      true,
    );
    expect(brief.anchorSignals).toContain("name: Example Team");
    expect(brief.styleSignals).toContain(
      "messaging.positioning: Evidence before assertion",
    );
    expect(serialized).not.toContain("PRIVATE CONTENT BODY");
    expect(serialized).not.toContain("PRIVATE ANCHOR BODY");
    expect(serialized).not.toContain("PRIVATE STYLE BODY");
  });

  test("reads a declared style guide's signals from its metadata", async () => {
    const harness = createHarness();
    harness.addEntities([
      {
        id: "style-guide",
        entityType: "style-guide",
        content: "PRIVATE STYLE BODY",
        metadata: {
          name: "House style",
          messaging: { positioning: "Evidence before assertion" },
        },
      },
    ]);

    const brief = await buildStarterCharacterBrief({
      entityService: harness.getEntityService(),
      profileKind: "team",
      profileCategory: "team",
      anchorEntity: null,
      includeAnchor: false,
    });

    expect(brief.styleSignals).toContain(
      "messaging.positioning: Evidence before assertion",
    );
    expect(JSON.stringify(brief)).not.toContain("PRIVATE STYLE BODY");
  });

  test("builds the public character from public content only", async () => {
    const harness = createHarness();
    harness.addEntities([
      {
        id: "public-topic",
        entityType: "topic",
        content: "---\ntitle: Knowledge graph design\n---\n",
        metadata: {},
      },
      {
        id: "shared-topic",
        entityType: "topic",
        content: "---\ntitle: Team retrospective\n---\n",
        metadata: {},
        visibility: "shared",
      },
      {
        id: "restricted-topic",
        entityType: "topic",
        content: "---\ntitle: Acme acquisition due diligence\n---\n",
        metadata: {},
        visibility: "restricted",
      },
    ]);

    const brief = await buildStarterCharacterBrief({
      entityService: harness.getEntityService(),
      profileKind: "professional",
      profileCategory: "person",
      anchorEntity: null,
      includeAnchor: false,
    });
    const serialized = JSON.stringify(brief);

    expect(serialized).toContain("Knowledge graph design");
    expect(serialized).not.toContain("Team retrospective");
    expect(serialized).not.toContain("Acme acquisition due diligence");
    expect(brief.capabilities).toContainEqual({
      entityType: "topic",
      count: 1,
    });
  });

  // A type read as its body: its fields are its metadata, and the body is
  // text whatever it opens with.
  test.each([
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ])(
    "reads a content signal from the fields of a body that opens with %s",
    async (_case, body) => {
      const harness = createHarness();
      harness.addEntities([
        {
          id: "titled",
          entityType: "memo",
          content: body,
          metadata: { title: "Knowledge graph design" },
        },
        { id: "untitled", entityType: "memo", content: body, metadata: {} },
      ]);
      const entityService = harness.getEntityService();

      const brief = await buildStarterCharacterBrief({
        entityService: {
          ...entityService,
          listEntities: entityService.listEntities.bind(entityService),
          getEntityCounts: entityService.getEntityCounts.bind(entityService),
          getEntityTypes: entityService.getEntityTypes.bind(entityService),
          getEntity: entityService.getEntity.bind(entityService),
          getEntityReadForm: () => "body",
        },
        profileKind: "professional",
        profileCategory: "person",
        anchorEntity: null,
        includeAnchor: false,
      });

      expect(brief.contentSignals).toEqual([
        { entityType: "memo", label: "title: Knowledge graph design" },
      ]);
    },
  );

  test("excludes content signals containing non-identity model labels", async () => {
    const harness = createHarness();
    harness.addEntities([
      {
        id: "legacy-model-topic",
        entityType: "topic",
        content: "---\ntitle: Rover migration notes\n---\n",
        metadata: {},
      },
      {
        id: "safe-topic",
        entityType: "topic",
        content: "---\ntitle: Knowledge graph design\n---\n",
        metadata: {},
      },
    ]);

    const brief = await buildStarterCharacterBrief({
      entityService: harness.getEntityService(),
      profileKind: "professional",
      profileCategory: "person",
      anchorEntity: null,
      includeAnchor: false,
    });
    const serialized = JSON.stringify(brief);

    expect(serialized).toContain("Knowledge graph design");
    expect(serialized).not.toContain("Rover migration notes");
  });
});

describe("legacy default fingerprints", () => {
  test("recognizes every known brain-character default", () => {
    expect(isLegacyBrainCharacterContent(currentLegacyBrain)).toBe(true);
    expect(isLegacyBrainCharacterContent(personalLegacyBrain)).toBe(true);
  });

  test("rejects partial customization and unknown fields", () => {
    expect(
      isLegacyBrainCharacterContent(
        currentLegacyBrain.replace(
          "role: Knowledge assistant",
          "role: Research partner",
        ),
      ),
    ).toBe(false);
    expect(
      isLegacyBrainCharacterContent(
        currentLegacyBrain.replace("name: Brain", "name: Brain\nnote: Mine"),
      ),
    ).toBe(false);
  });

  test("recognizes content-owned and base-only anchor defaults", () => {
    expect(isLegacyAnchorProfileContent(legacyAnchor)).toBe(true);
    expect(isLegacyAnchorProfileContent("---\nname: Unknown\n---\n")).toBe(
      true,
    );
    expect(
      isLegacyAnchorProfileContent(
        `${legacyAnchor}\nThis profile has been customized.`,
      ),
    ).toBe(false);
    expect(
      isLegacyAnchorProfileContent(
        "---\nname: Unknown\nkind: person\nintro: Custom\n---\n",
      ),
    ).toBe(false);
  });
});

describe("starter identity lifecycle", () => {
  test("waits for shell readiness and settled startup content after successful initial sync", async () => {
    const harness = createHarness();
    let generationCalls = 0;
    await installTestProfile(harness, {
      onGenerate: () => {
        generationCalls += 1;
      },
    });
    await harness.finalizeRegistration();

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );

    expect(generationCalls).toBe(0);
    expect(
      await harness.getEntityService().getEntity({
        entityType: "brain-character",
        id: "brain-character",
      }),
    ).toBeNull();

    await harness.sendMessage("system:shell:ready", {}, "shell");

    expect(generationCalls).toBe(0);

    await harness.sendMessage("system:startup-content:settled", {}, "shell");

    expect(generationCalls).toBe(1);
    expect(
      await harness.getEntityService().getEntity({
        entityType: "brain-character",
        id: "brain-character",
      }),
    ).not.toBeNull();
  });

  test("seeds missing identity after successful initial sync", async () => {
    const harness = createHarness("notes.example.com", "team");
    let generationPrompt = "";
    await installTestProfile(harness, {
      onGenerate: (prompt) => {
        generationPrompt = prompt;
      },
    });
    await signalShellReady(harness);

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );

    const brain = await harness.getEntityService().getEntity({
      entityType: "brain-character",
      id: "brain-character",
    });
    const anchor = await harness.getEntityService().getEntity({
      entityType: "anchor-profile",
      id: "anchor-profile",
    });

    expect(brain).not.toBeNull();
    expect(anchor).not.toBeNull();
    if (!brain || !anchor) throw new Error("Starter identity was not created");

    const character = parseMarkdownWithFrontmatter(
      brain.content,
      brainCharacterBodySchema,
    ).metadata;
    const profile = parseMarkdownWithFrontmatter(
      anchor.content,
      rawFrontmatterSchema,
    );

    expect(character.name).not.toBe("Brain");
    expect(character.role).toBe(generatedCharacter.role);
    expect(character.purpose).toBe(generatedCharacter.purpose);
    expect(character.values).toEqual(generatedCharacter.values);
    expect(profile.metadata).not.toHaveProperty("kind");
    expect(profile.metadata["name"]).toBe(`Anchor for ${character.name}`);
    expect(profile.content).toContain("picked");
    expect(generationPrompt).toContain('"profileKind": "team"');
    expect(generationPrompt).toContain('"profileCategory": "team"');
  });

  test("migrates exact defaults and is idempotent", async () => {
    const harness = createHarness();
    let generationCalls = 0;
    await installTestProfile(harness, {
      onGenerate: () => {
        generationCalls += 1;
      },
    });
    await signalShellReady(harness);
    await harness.getEntityService().createEntity({
      entity: {
        id: "brain-character",
        entityType: "brain-character",
        content: currentLegacyBrain,
        metadata: {},
      },
    });
    await harness.getEntityService().createEntity({
      entity: {
        id: "anchor-profile",
        entityType: "anchor-profile",
        content: legacyAnchor,
        metadata: {},
      },
    });

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );
    const migratedBrain = await harness.getEntityService().getEntity({
      entityType: "brain-character",
      id: "brain-character",
    });
    const migratedAnchor = await harness.getEntityService().getEntity({
      entityType: "anchor-profile",
      id: "anchor-profile",
    });
    if (!migratedBrain || !migratedAnchor) {
      throw new Error("Legacy identity disappeared during migration");
    }

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );
    const repeatedBrain = await harness.getEntityService().getEntity({
      entityType: "brain-character",
      id: "brain-character",
    });
    const repeatedAnchor = await harness.getEntityService().getEntity({
      entityType: "anchor-profile",
      id: "anchor-profile",
    });

    expect(migratedBrain.content).not.toBe(currentLegacyBrain);
    expect(migratedAnchor.content).not.toBe(legacyAnchor);
    expect(repeatedBrain?.content).toBe(migratedBrain.content);
    expect(repeatedAnchor?.content).toBe(migratedAnchor.content);
    expect(generationCalls).toBe(1);
  });

  test("migrates a legacy anchor without generating over its customized brain", async () => {
    const harness = createHarness();
    let generationCalls = 0;
    await installTestProfile(harness, {
      generateCharacter: async () => {
        generationCalls += 1;
        throw new Error("AI should not be called");
      },
    });
    await signalShellReady(harness);
    const customBrain = `---
name: Atlas
role: Research partner
purpose: Keep project knowledge connected
values:
  - context
---
`;
    await harness.getEntityService().createEntity({
      entity: {
        id: "brain-character",
        entityType: "brain-character",
        content: customBrain,
        metadata: {},
      },
    });
    await harness.getEntityService().createEntity({
      entity: {
        id: "anchor-profile",
        entityType: "anchor-profile",
        content: legacyAnchor,
        metadata: {},
      },
    });

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );

    const brain = await harness.getEntityService().getEntity({
      entityType: "brain-character",
      id: "brain-character",
    });
    const anchor = await harness.getEntityService().getEntity({
      entityType: "anchor-profile",
      id: "anchor-profile",
    });
    expect(brain?.content).toBe(customBrain);
    expect(anchor?.content).toContain("name: Anchor for Atlas");
    expect(generationCalls).toBe(0);
  });

  test("preserves non-public authored identity without taking the create branch", async () => {
    const harness = createHarness();
    let generationCalls = 0;
    await installTestProfile(harness, {
      onGenerate: () => {
        generationCalls += 1;
      },
    });
    await signalShellReady(harness);

    const customBrain = `---
name: Atlas
role: Research partner
purpose: Keep project knowledge connected
values:
  - context
---
`;
    const customAnchor = `---
name: Ada
kind: person
intro: Custom profile
---
Authored story.
`;
    const entityService = harness.getEntityService();
    await entityService.createEntity({
      entity: {
        id: "brain-character",
        entityType: "brain-character",
        content: customBrain,
        metadata: {},
      },
    });
    await entityService.createEntity({
      entity: {
        id: "anchor-profile",
        entityType: "anchor-profile",
        content: customAnchor,
        metadata: {},
        visibility: "restricted",
      },
    });
    const createEntity = spyOn(entityService, "createEntity");
    const getEntity = spyOn(entityService, "getEntity");

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );

    const anchor = await entityService.getEntity({
      entityType: "anchor-profile",
      id: "anchor-profile",
      visibilityScope: "restricted",
    });
    expect(anchor?.content).toBe(customAnchor);
    expect(getEntity).toHaveBeenCalledWith({
      entityType: "brain-character",
      id: "brain-character",
      visibilityScope: "restricted",
    });
    expect(getEntity).toHaveBeenCalledWith({
      entityType: "anchor-profile",
      id: "anchor-profile",
      visibilityScope: "restricted",
    });
    expect(createEntity).not.toHaveBeenCalled();
    expect(generationCalls).toBe(0);
  });

  test("preserves independently customized singletons without calling AI", async () => {
    const harness = createHarness();
    let generationCalls = 0;
    await installTestProfile(harness, {
      onGenerate: () => {
        generationCalls += 1;
      },
    });
    await signalShellReady(harness);
    const customBrain = currentLegacyBrain.replace(
      "role: Knowledge assistant",
      "role: Research partner",
    );
    const customAnchor = `---
name: Ada
kind: person
intro: Custom profile
---
Authored story.
`;
    await harness.getEntityService().createEntity({
      entity: {
        id: "brain-character",
        entityType: "brain-character",
        content: customBrain,
        metadata: {},
      },
    });
    await harness.getEntityService().createEntity({
      entity: {
        id: "anchor-profile",
        entityType: "anchor-profile",
        content: customAnchor,
        metadata: {},
      },
    });

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );

    expect(
      (
        await harness.getEntityService().getEntity({
          entityType: "brain-character",
          id: "brain-character",
        })
      )?.content,
    ).toBe(customBrain);
    expect(
      (
        await harness.getEntityService().getEntity({
          entityType: "anchor-profile",
          id: "anchor-profile",
        })
      )?.content,
    ).toBe(customAnchor);
    expect(generationCalls).toBe(0);
  });

  test.each([
    ["placeholders", currentLegacyBrain, legacyAnchor],
    ["nothing", undefined, undefined],
  ])(
    "keeps what was written over %s while the character was being made",
    async (_case, brainBefore, anchorBefore) => {
      const harness = createHarness();
      const entities = harness.getEntityService();
      const store = async (
        entityType: string,
        content: string,
      ): Promise<void> => {
        const entity = {
          id: entityType,
          entityType,
          content,
          metadata: {},
        };
        const stored = await entities.getEntity({ entityType, id: entityType });
        if (stored)
          await entities.updateEntity({ entity: { ...stored, content } });
        else await entities.createEntity({ entity });
      };
      const read = async (entityType: string): Promise<string | undefined> =>
        (await entities.getEntity({ entityType, id: entityType }))?.content;
      const ownBrain = currentLegacyBrain
        .replace("name: Brain", "name: Ada's brain")
        .replace("role: Knowledge assistant", "role: Research partner");
      const ownAnchor = "---\nname: Ada\nkind: person\n---\nAuthored story.\n";
      await installTestProfile(harness, {
        generateCharacter: async () => {
          await store("brain-character", ownBrain);
          await store("anchor-profile", ownAnchor);
          return generatedCharacter;
        },
      });
      await signalShellReady(harness);
      if (brainBefore) await store("brain-character", brainBefore);
      if (anchorBefore) await store("anchor-profile", anchorBefore);

      await harness.sendMessage(
        "sync:initial:completed",
        { success: true },
        "directory-sync",
      );

      expect(await read("brain-character")).toBe(ownBrain);
      expect(await read("anchor-profile")).toBe(ownAnchor);
    },
  );

  test("names the brain's own name in the anchor's placeholder when it got one meanwhile", async () => {
    const harness = createHarness();
    const entities = harness.getEntityService();
    await installTestProfile(harness, {
      generateCharacter: async () => {
        await entities.createEntity({
          entity: {
            id: "brain-character",
            entityType: "brain-character",
            content: currentLegacyBrain
              .replace("name: Brain", "name: Ada's brain")
              .replace("role: Knowledge assistant", "role: Research partner"),
            metadata: {},
          },
        });
        return generatedCharacter;
      },
    });
    await signalShellReady(harness);

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );

    expect(
      (
        await entities.getEntity({
          entityType: "anchor-profile",
          id: "anchor-profile",
        })
      )?.content,
    ).toContain("Ada's brain");
  });

  test("defers all mutation after AI failure and retries later", async () => {
    const harness = createHarness();
    let shouldFail = true;
    await installTestProfile(harness, {
      generateCharacter: async () => {
        if (shouldFail) throw new Error("Provider unavailable");
        return generatedCharacter;
      },
    });
    await signalShellReady(harness);

    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );
    expect(
      await harness.getEntityService().getEntity({
        entityType: "brain-character",
        id: "brain-character",
      }),
    ).toBeNull();
    expect(
      await harness.getEntityService().getEntity({
        entityType: "anchor-profile",
        id: "anchor-profile",
      }),
    ).toBeNull();

    shouldFail = false;
    await harness.sendMessage(
      "sync:initial:completed",
      { success: true },
      "directory-sync",
    );
    expect(
      await harness.getEntityService().getEntity({
        entityType: "brain-character",
        id: "brain-character",
      }),
    ).not.toBeNull();
    expect(
      await harness.getEntityService().getEntity({
        entityType: "anchor-profile",
        id: "anchor-profile",
      }),
    ).not.toBeNull();
  });

  test("does nothing when initial sync fails", async () => {
    const harness = createHarness();
    let generationCalls = 0;
    await installTestProfile(harness, {
      onGenerate: () => {
        generationCalls += 1;
      },
    });
    await signalShellReady(harness);

    await harness.sendMessage(
      "sync:initial:completed",
      { success: false },
      "directory-sync",
    );

    expect(
      await harness.getEntityService().getEntity({
        entityType: "brain-character",
        id: "brain-character",
      }),
    ).toBeNull();
    expect(generationCalls).toBe(0);
  });
});

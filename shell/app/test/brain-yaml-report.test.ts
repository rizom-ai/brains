import { describe, expect, it, spyOn } from "bun:test";
import type { IEntityService } from "@brains/entity-service";
import { createMockLogger } from "@brains/test-utils";
import { ConsoleLogger } from "@brains/utils/logger";
import { App, type AppRuntimeOptions } from "../src/app";
import { defineBrain } from "../src/brain-definition";
import { resolve } from "../src/brain-resolver";
import { defineBundle } from "../src/bundle-definition";
import {
  CONVENTIONAL_SITE_CONTENT_PACKAGE_REF,
  applyConventionalSiteRefs,
  parseBrainYaml,
} from "../src/instance-overrides";
import type { InitializeOptions } from "../src/shell-config";
import type { AppConfig } from "../src/types";
import { createMockShell } from "./helpers/mock-shell";

const nothing = (): [] => [];

const definition = defineBrain({
  name: "test",
  version: "1.0.0",
  capabilities: [
    ["note", nothing, {}],
    ["analytics", nothing, {}],
    ["newsletter", nothing, {}],
  ],
  interfaces: [["chat", nothing, (): Record<string, unknown> => ({})]],
  bundles: [
    defineBundle({
      id: "core",
      members: ["note", "newsletter"],
      evalDisable: ["newsletter"],
    }),
  ],
  permissions: { entityActions: { memo: { create: "trusted" } } },
});

/** What a start says about this brain.yaml, and what it runs. */
function start(
  yaml: string,
  siteContentDefinitionsRef?: string,
): { warnings: string[]; config: AppConfig } {
  const warnings: string[] = [];
  const written = parseBrainYaml(yaml);
  const config = resolve(
    definition,
    {},
    siteContentDefinitionsRef
      ? applyConventionalSiteRefs(written.overrides, {
          siteContentDefinitionsRef,
        })
      : written.overrides,
    {
      ...createMockLogger(),
      warn: (message: string): void => {
        warnings.push(message);
      },
    },
    written,
  );
  return { warnings, config };
}

describe("what brain.yaml gets wrong", () => {
  it("does not name a plugin only the build configures", () => {
    const yaml = "brain: brain\nbundles: [core]\n";
    expect(start(yaml, CONVENTIONAL_SITE_CONTENT_PACKAGE_REF).warnings).toEqual(
      [],
    );

    // The same key is named once a person writes it.
    expect(
      start(
        `${yaml}plugins:\n  site-content: { tone: dry }\n`,
        CONVENTIONAL_SITE_CONTENT_PACKAGE_REF,
      ).warnings,
    ).toEqual([
      'brain.yaml plugins names "site-content", which is not a capability or interface of this brain; it is ignored. Known: analytics, chat, newsletter, note',
    ]);
  });

  it("tells settings of a plugin the bundles leave out from a typo", () => {
    expect(
      start(`brain: brain
bundles: [core]
plugins:
  note: { a: 1 }
  analytics: { site: x }
  chat: { room: y }
`).warnings,
    ).toEqual([
      'brain.yaml plugins names "analytics", which exists but is not part of this brain; its settings are ignored. To use it, name it under add or select a bundle that has it.',
      'brain.yaml plugins names "chat", which exists but is not part of this brain; its settings are ignored. To use it, name it under add or select a bundle that has it.',
    ]);
  });

  it("does not repeat to a person what they removed, or what eval mode turns off", () => {
    expect(
      start(`brain: brain
bundles: [core]
mode: eval
remove: [note]
plugins:
  note: { a: 1 }
  newsletter: { a: 1 }
`).warnings,
    ).toEqual([]);
  });

  it("names unknown fields under site and permissions, with the near name", () => {
    expect(
      start(`brain: brain
bundles: [core]
site:
  varient: wide
permissions:
  trustd: ["discord:1"]
  rules:
    - { pattern: "discord:*", level: trusted }
    - { pattern: "slack:*", level: public, reason: guests }
`).warnings,
    ).toEqual([
      'brain.yaml site names "varient", which is not a setting there; it is ignored. Did you mean "variant"?',
      'brain.yaml permissions names "trustd", which is not a setting there; it is ignored. Did you mean "trusted"?',
      'brain.yaml permissions.rules.1 names "reason", which is not a setting there; it is ignored. Known: level, pattern',
    ]);
  });
});

describe("entity types brain.yaml names under permissions", () => {
  const yaml = `brain: brain
bundles: [core]
permissions:
  entityActions:
    "*": { create: admin }
    note: { create: trusted }
    nott: { create: trusted }
  groupActions:
    editors:
      "*": [create]
      note: [update]
      lnik: [create]
`;

  const boot = async (
    config: AppConfig,
    options?: InitializeOptions,
    runtime?: AppRuntimeOptions,
  ): Promise<string[]> => {
    const entities: Pick<IEntityService, "getEntityTypes"> = {
      getEntityTypes: () => ["note", "link"],
    };
    const shell = Object.assign(createMockShell(), {
      getEntityService: () => entities,
    });
    const warn = spyOn(ConsoleLogger.getInstance(), "warn");
    warn.mockImplementation(() => undefined);
    try {
      await App.create(config, shell).initialize(options, runtime);
      return warn.mock.calls.map(([message]) => message);
    } finally {
      warn.mockRestore();
    }
  };

  const expected = [
    'brain.yaml permissions.entityActions names "nott", which is not an entity type of this brain; it is ignored. Did you mean "note"?',
    'brain.yaml permissions.groupActions.editors names "lnik", which is not an entity type of this brain; it is ignored. Did you mean "link"?',
  ];

  it("names the unknown ones a person wrote, never the brain's own", async () => {
    const { warnings, config } = start(yaml);
    expect(warnings).toEqual([]);
    // "memo" is the definition's, for a type nothing registers here.
    expect(await boot(config)).toEqual(expected);
  });

  it("says it once per start", async () => {
    const { config } = start(yaml);
    expect(await boot(config, undefined, { processRole: "worker" })).toEqual(
      expected,
    );
    expect(await boot(config, undefined, { processRole: "web" })).toEqual([]);
    expect(await boot(config, { mode: "register-only" })).toEqual([]);
  });
});

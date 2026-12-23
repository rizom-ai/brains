import { describe, expect, test } from "bun:test";
import type { BaseEntity } from "@brains/plugins";

import {
  GroupingDefinitionSource,
  type MemberGroup,
} from "../src/grouping-definition-source";

import { readGroupingDefinitions } from "../src/grouping-definitions";
import { createStudioPlugins } from "./studio-plugins";
import { groupingDefinitionsFrontmatterSchema } from "../src/grouping-definitions-contract";
import { isDeclaredEntityType } from "@brains/plugins/test";

type DefinitionRow = Pick<BaseEntity, "content" | "contentHash">;
const areas = { label: "Areas", excludeTypes: ["post"], multiple: true };

function document(groupings: unknown): string {
  return `---\nvisibility: shared\ngroupings: ${JSON.stringify(groupings)}\n---\n`;
}

describe("grouping definitions contract", () => {
  test("requires cardinality independently of an optional list", () => {
    expect(
      groupingDefinitionsFrontmatterSchema.parse({ groupings: { areas } }),
    ).toEqual({ groupings: { areas } });
    expect(
      groupingDefinitionsFrontmatterSchema.safeParse({
        groupings: { areas: { label: "Areas" } },
      }).success,
    ).toBe(false);
    expect(
      groupingDefinitionsFrontmatterSchema.safeParse({
        groupings: { areas: { ...areas, values: [] } },
      }).success,
    ).toBe(false);
    expect(
      groupingDefinitionsFrontmatterSchema.safeParse({
        groupings: { areas: { ...areas, values: ["", ""] } },
      }).success,
    ).toBe(false);
    expect(
      groupingDefinitionsFrontmatterSchema.safeParse({
        groupings: { areas: { ...areas, values: ["Acme", "Acme"] } },
      }).success,
    ).toBe(false);
    expect(
      groupingDefinitionsFrontmatterSchema.safeParse({
        groupings: { areas: { ...areas, field: "different" } },
      }).success,
    ).toBe(false);
  });
  test("preserves exact values and refuses more than twenty definitions", () => {
    const definitions = {
      areas: { ...areas, values: [" Acme, Inc. ", "Acme", "acme"] },
    };
    expect(readGroupingDefinitions(document(definitions))).toEqual({
      groupings: definitions,
    });
    expect(
      groupingDefinitionsFrontmatterSchema.safeParse({
        groupings: Object.fromEntries(
          Array.from({ length: 21 }, (_, index) => [`group-${index}`, areas]),
        ),
      }).success,
    ).toBe(false);
  });
  test("keeps even malformed stored documents reconstructable for repair", () => {
    const type = createStudioPlugins().find((plugin) =>
      isDeclaredEntityType(plugin),
    );
    if (!isDeclaredEntityType(type)) throw new Error("No type plugin");
    const content = "---\ngroupings: [broken\n---\n";
    expect(type.adapter.fromMarkdown(content)).toMatchObject({
      id: "grouping-definitions",
      content,
      metadata: {},
    });
    expect(() => readGroupingDefinitions(content)).toThrow();
    expect(type.adapter.hasBody).toBe(false);
    expect(type.adapter.isSingleton).toBe(true);
  });
});

describe("definition source snapshots", () => {
  test("a project default follows authored overrides and never opens a broken closed grouping", async () => {
    let content = document({ areas });
    const source = new GroupingDefinitionSource({
      projectKey: "initiatives",
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<DefinitionRow> => ({
        content,
        contentHash: content,
      }),
      validate: (): void => {},
      replace: (): void => {},
    });
    await source.ensureCurrent();
    expect(source.getEffectiveSnapshot().groupings).toEqual({
      areas,
      initiatives: { label: "Projects", multiple: true },
    });
    const override = { ...areas, label: "Clients", values: ["Fleet"] };
    content = document({ areas, initiatives: override });
    await source.ensureCurrent({ afterWrite: true });
    expect(source.getEffectiveSnapshot().groupings).toEqual({
      areas,
      initiatives: override,
    });
    content = document({ areas, initiatives: { ...override, values: [] } });
    await source.ensureCurrent();
    expect(source.getEffectiveSnapshot().groupings).toEqual({ areas });
    expect(source.getSnapshot().issues.length).toBeGreaterThan(0);
    content = document({ areas });
    await source.ensureCurrent();
    expect(source.getEffectiveSnapshot().groupings["initiatives"]).toEqual({
      label: "Projects",
      multiple: true,
    });
  });
  test("an incompatible project key cannot break unrelated groupings", async () => {
    const source = new GroupingDefinitionSource({
      projectKey: "title",
      getContributorTypes: (): string[] => ["note"],
      read: async (): Promise<DefinitionRow> => ({
        content: document({ areas }),
        contentHash: "one",
      }),
      validate: (groups): void => {
        if (groups.some((g) => g.key === "title"))
          throw new Error("Reserved field");
      },
      replace: (groups): void => {
        expect(groups.map((g) => g.key)).toEqual(["areas"]);
      },
    });
    await source.ensureCurrent();
    expect(source.getSnapshot().issues).toEqual([
      { path: ["groupings", "title"], message: "Reserved field" },
    ]);
  });
  test("reuses a content revision, publishes removals and cannot be changed through a returned snapshot", async () => {
    let content: string | undefined = document({ areas });
    let reads = 0;
    const replacements: unknown[] = [];
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<DefinitionRow | null> => {
        reads++;
        return content === undefined ? null : { content, contentHash: content };
      },
      validate: (): void => {},
      replace: (next): void => {
        replacements.push(next);
      },
    });
    await source.ensureCurrent();
    await source.ensureCurrent();
    expect(reads).toBe(2);
    // Its cardinality is published with it, for a reader that chooses a value.
    expect(replacements).toEqual([
      [
        {
          key: "areas",
          field: "areas",
          label: "Areas",
          types: ["note"],
          multiple: true,
        },
      ],
    ]);
    const snapshot = source.getSnapshot();
    snapshot.groupings["areas"]?.excludeTypes?.push("note");
    expect(source.getSnapshot().groupings["areas"]?.excludeTypes).toEqual([
      "post",
    ]);
    content = undefined;
    await source.ensureCurrent();
    expect(replacements).toHaveLength(2);
    expect(replacements[1]).toEqual([]);
    expect(source.getSnapshot().groupings).toEqual({});
  });
  test("publishes the values a closed grouping allows, as written", async () => {
    const replacements: unknown[] = [];
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<DefinitionRow> => {
        const content = document({
          clients: {
            label: "Clients",
            multiple: false,
            values: [" Acme, Inc. ", "Beta"],
          },
        });
        return { content, contentHash: content };
      },
      validate: (): void => {},
      replace: (next): void => {
        replacements.push(next);
      },
    });

    await source.ensureCurrent();

    expect(replacements).toEqual([
      [
        {
          key: "clients",
          field: "clients",
          label: "Clients",
          types: ["note", "post"],
          multiple: false,
          values: [" Acme, Inc. ", "Beta"],
        },
      ],
    ]);
  });
  test("drops only invalid entries and explains them without changing valid labels", async () => {
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<DefinitionRow> => ({
        content: document({
          areas,
          broken: { ...areas, label: "Conflicting field" },
          invalid: { ...areas, multiple: "yes" },
          control: { ...areas, types: ["note", "grouping-definitions"] },
        }),
        contentHash: "one",
      }),
      validate: (next): void => {
        if (next.some((entry) => entry.key === "broken"))
          throw new Error("Schema conflict: broken");
      },
      replace: (): void => {},
    });
    await source.ensureCurrent();
    expect(source.getSnapshot().groupings).toEqual({ areas });
    expect(source.getSnapshot().issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ["groupings", "broken"],
          message: "Schema conflict: broken",
        }),
        expect.objectContaining({ path: ["groupings", "invalid", "multiple"] }),
        expect.objectContaining({ path: ["groupings", "control"] }),
      ]),
    );
  });
  test("malformed YAML clears stale definitions but a transport failure preserves them and rejects the operation", async () => {
    let content = document({ areas });
    let unavailable = false;
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<DefinitionRow> => {
        if (unavailable) throw new Error("Database unavailable");
        return { content, contentHash: content };
      },
      validate: (): void => {},
      replace: (): void => {},
    });
    await source.ensureCurrent();
    unavailable = true;
    const failure = await source
      .ensureCurrent()
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ message: "Database unavailable" });
    expect(source.getSnapshot().groupings).toEqual({ areas });
    unavailable = false;
    content = "---\ngroupings: [broken\n---\n";
    await source.ensureCurrent();
    expect(source.getSnapshot().groupings).toEqual({});
    expect(source.getSnapshot().issues).toHaveLength(1);
  });
  test("retries failed publication without exposing a partial snapshot", async () => {
    const row = { content: document({ areas }), contentHash: "one" };
    let fail = true;
    let replacements = 0;
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<DefinitionRow> => row,
      validate: (): void => {},
      replace: (): void => {
        replacements++;
        if (fail) throw new Error("Registry unavailable");
      },
    });
    expect(
      await source.ensureCurrent().catch((error: unknown) => error),
    ).toMatchObject({ message: "Registry unavailable" });
    expect(source.getSnapshot().groupings).toEqual({});
    fail = false;
    await source.ensureCurrent();
    expect(source.getSnapshot().groupings).toEqual({ areas });
    expect(replacements).toBe(2);
    row.content = document({}); // Same row object and even the same stored hash.
    await source.ensureCurrent();
    expect(source.getSnapshot().groupings).toEqual({});
  });
  test.each([null, [], "invalid"])(
    "reports an invalid stored grouping mapping: %j",
    async (groupings) => {
      const source = new GroupingDefinitionSource({
        getContributorTypes: (): string[] => ["note", "post"],
        read: async (): Promise<DefinitionRow> => ({
          content: document(groupings),
          contentHash: "one",
        }),
        validate: (): void => {},
        replace: (): void => {},
      });
      await source.ensureCurrent();
      expect(source.getSnapshot().groupings).toEqual({});
      expect(source.getSnapshot().issues).toEqual([
        expect.objectContaining({ path: ["groupings"] }),
      ]);
    },
  );
  test("existing timestamps detect identical source restored between reads, while local saves retain delta scans", async () => {
    const row = {
      content: document({ areas }),
      contentHash: "same",
      updated: "first",
    };
    const rescans: Array<boolean | undefined> = [];
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<typeof row> => row,
      validate: (): void => {},
      replace: (_groupings, options): void => {
        rescans.push(options?.reprojectExisting);
      },
    });
    await source.ensureCurrent();
    row.updated = "restored";
    await source.ensureCurrent();
    expect(rescans).toEqual([true, true]);
    await source.ensureCurrent();
    expect(rescans).toHaveLength(2);
    row.updated = "local edit";
    row.content = document({ areas: { ...areas, label: "Research" } });
    await source.ensureCurrent({ afterWrite: true });
    expect(rescans).toEqual([true, true, false]);
  });

  test("serializes overlapping refreshes so an old read cannot overwrite a newer revision", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let reads = 0;
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post"],
      read: async (): Promise<DefinitionRow> => {
        reads++;
        if (reads === 1) {
          await gate;
          return { content: document({ areas }), contentHash: "old" };
        }
        return { content: document({}), contentHash: "new" };
      },
      validate: (): void => {},
      replace: (): void => {},
    });
    const first = source.ensureCurrent();
    const second = source.ensureCurrent();
    release?.();
    await Promise.all([first, second]);
    expect(reads).toBe(2);
    expect(source.getSnapshot().groupings).toEqual({});
  });
});

describe("groups a collection type brings with it", () => {
  test("publishes a member group without an authored definition, which cannot take its key", async () => {
    const replacements: (readonly unknown[])[] = [];
    const content = document({
      series: { label: "My series", multiple: true },
      areas,
    });
    const source = new GroupingDefinitionSource({
      getContributorTypes: (): string[] => ["note", "post", "series"],
      // Only types that declare the series field join a series.
      getMemberGroups: (): MemberGroup[] => [
        {
          entityType: "series",
          label: "Series",
          multiple: false,
          types: ["post"],
        },
      ],
      read: async (): Promise<DefinitionRow> => ({
        content,
        contentHash: content,
      }),
      validate: (): void => {},
      replace: (next): void => {
        replacements.push(next);
      },
    });
    await source.ensureCurrent();

    expect(replacements.at(-1)).toEqual([
      {
        key: "series",
        field: "series",
        label: "Series",
        types: ["post"],
        multiple: false,
      },
      {
        key: "areas",
        field: "areas",
        label: "Areas",
        types: ["note", "series"],
        multiple: true,
      },
    ]);
    expect(source.getSnapshot().issues).toEqual([
      {
        path: ["groupings", "series"],
        message: "Series is built in; it cannot be defined here.",
      },
    ]);
    // What Studio reads offers the built-in group beside the authored ones;
    // the authored snapshot keeps only what the document defines.
    expect(source.getEffectiveSnapshot().groupings["series"]).toEqual({
      label: "Series",
      multiple: false,
      excludeTypes: ["note", "series"],
    });
    expect(source.getSnapshot().groupings["series"]).toBeUndefined();
  });
});

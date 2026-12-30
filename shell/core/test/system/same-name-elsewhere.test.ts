import { describe, expect, it } from "bun:test";
import type { ToolContext } from "@brains/mcp-service";
import type { BaseEntity, EntityTypeConfig } from "@brains/entity-service";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

type Level = NonNullable<ToolContext["userPermissionLevel"]>;

function entry(
  entityType: string,
  id: string,
  { title = id, ...rest }: Partial<BaseEntity> & { title?: string } = {},
): BaseEntity {
  return {
    id,
    entityType,
    content: `body of ${id}`,
    contentHash: `hash-${id}`,
    visibility: "public",
    metadata: { title, status: "published" },
    created: "2026-05-01T00:00:00.000Z",
    updated: "2026-05-01T00:00:00.000Z",
    ...rest,
  };
}

const cityPulse = entry("case-study", "city-pulse", { title: "CityPulse" });
const elsewhere =
  "That name belongs to case-study/city-pulse: go on with that entry.";

async function call(
  name: string,
  input: Record<string, unknown>,
  entities: BaseEntity[],
  level: Level = "admin",
): Promise<string> {
  const services = createMockSystemServices();
  // A type with no entries of its own is still a registered type.
  services.addEntities([entry("project", "harbor-launch"), ...entities]);
  const configOf = services.entityRegistry.getEntityTypeConfig.bind(
    services.entityRegistry,
  );
  services.entityRegistry.getEntityTypeConfig = (
    type: string,
  ): EntityTypeConfig =>
    type === "project"
      ? { ...configOf(type), embeddable: false }
      : configOf(type);
  const tool = createSystemTools(services).find(
    (candidate) => candidate.name === name,
  );
  if (!tool) throw new Error(`${name} not found`);
  return JSON.stringify(
    await tool.handler(input, {
      interfaceType: "test",
      actor: { kind: "user", userId: "test" },
      userPermissionLevel: level,
    }),
  );
}

const get = (
  id: string,
  entities: BaseEntity[],
  level?: Level,
): Promise<string> =>
  call("system_get", { entityType: "project", id }, entities, level);

describe("a name that is an entry of another type", () => {
  it("is named when the asked type has none, by id or by title", async () => {
    expect(await get("city-pulse", [cityPulse])).toContain(elsewhere);
    expect(await get("CityPulse", [cityPulse])).toContain(elsewhere);
  });

  it("is named when it was to be rendered", async () => {
    const reply = await call(
      "system_generate",
      {
        operation: {
          kind: "attachment",
          source: { entityType: "project", entityId: "city-pulse" },
          attachmentType: "og-image",
        },
      },
      [cityPulse],
    );
    expect(reply).toContain("source-not-found");
    expect(reply).toContain(elsewhere);
  });

  it("is named when a type outside the search index was searched for it", async () => {
    const search = (query: string): Promise<string> =>
      call(
        "system_search",
        { query, scope: { kind: "type", entityType: "project" } },
        [cityPulse],
      );
    expect(await search("city-pulse")).toContain(elsewhere);
    expect(await search("harbor-launch")).not.toContain("That name");
  });

  it("leaves the choice when several types have it", async () => {
    expect(
      await get("city-pulse", [
        cityPulse,
        entry("post", "pulse-post", { title: "city-pulse" }),
      ]),
    ).toContain(
      "That name belongs to case-study/city-pulse and post/pulse-post: go on with the one that fits what was asked.",
    );
  });

  it("stays unsaid when the asker may not see it", async () => {
    const plain = "Entity not found: project/city-pulse";
    const kept = { ...cityPulse, visibility: "restricted" as const };
    const draft = {
      ...cityPulse,
      metadata: { title: "CityPulse", status: "draft" },
    };
    expect(await get("city-pulse", [kept], "public")).toContain(`"${plain}"`);
    expect(await get("city-pulse", [kept], "trusted")).toContain(`"${plain}"`);
    expect(await get("city-pulse", [draft], "public")).toContain(`"${plain}"`);
  });

  it("changes nothing when the name is nowhere", async () => {
    expect(await get("river-atlas", [cityPulse])).toContain(
      '"Entity not found: project/river-atlas"',
    );
  });
});

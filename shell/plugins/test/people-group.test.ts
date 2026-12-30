import { describe, expect, it } from "bun:test";
import type { BaseEntity } from "@brains/entity-service";
import { peopleGroupOf } from "../src/service/people-group";
import { createPluginHarness } from "../src/test/harness";
import { createMockAuthBackend } from "../src/test/mock-auth-backend";

const backend = createMockAuthBackend();

describe("keeping a record for a people group", () => {
  it("answers with the hash of what it wrote, not of an edit saved right after", async () => {
    const service = createPluginHarness().getEntityService();
    const read = async (): Promise<BaseEntity> => {
      const found = await service.getEntityRaw({
        entityType: "note",
        id: "minutes",
        visibilityScope: "restricted",
      });
      if (!found) throw new Error("Missing note");
      return found;
    };
    await service.createEntity({
      entity: {
        id: "minutes",
        entityType: "note",
        visibility: "restricted",
        content: "Minutes",
        metadata: {},
      },
    });
    const before = (await read()).contentHash;
    const group = await peopleGroupOf(
      {
        auth: {
          bindBackend: () => (): void => {},
          listAssignableMembers: async (): Promise<[]> => [],
          get: () => ({
            ...backend,
            listUsers: async (): ReturnType<typeof backend.listUsers> => [],
            peopleGroups: {
              ...backend.peopleGroups,
              list: async (): ReturnType<typeof backend.peopleGroups.list> => [
                {
                  id: "grp_board",
                  name: "Board",
                  memberPersonIds: [],
                  hasRoom: false,
                },
              ],
            },
          }),
        },
        entityService: {
          ...service,
          updateEntity: async (request) => {
            const result = await service.updateEntity(request);
            await service.updateEntity({
              entity: { ...(await read()), content: "A person's own words" },
            });
            return result;
          },
        },
      },
      "grp_board",
    );

    const shared = await group?.share({ entityType: "note", id: "minutes" });

    expect((await read()).content).toContain("A person's own words");
    expect(shared?.replaced).toBe(before);
    expect(shared?.hash).toEqual(expect.any(String));
    expect(shared?.hash).not.toBe((await read()).contentHash);
  });
});

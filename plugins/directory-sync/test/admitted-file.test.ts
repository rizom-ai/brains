import { describe, expect, it } from "bun:test";
import {
  assertAdmittedDestination,
  statAdmittedFile,
} from "../src/lib/admitted-file";
import type {
  EntityFileStat,
  FileOperations,
} from "../src/lib/file-operations";

const admission = { entityType: "image", id: "cover" };

function stat(entityType: string, id: string): EntityFileStat {
  return {
    fullPath: `/sync/${entityType}/${id}.png`,
    entityType,
    id,
    sizeBytes: 1,
    created: new Date(0),
    updated: new Date(0),
  };
}

describe("admitted import files", () => {
  it("refuses a path that now names another record", () => {
    expect(() =>
      assertAdmittedDestination(
        { entityType: "image", id: "other" },
        admission,
      ),
    ).toThrow("Directory import destination changed after admission");
    expect(() =>
      assertAdmittedDestination(
        { entityType: "document", id: "cover" },
        admission,
      ),
    ).toThrow("Directory import destination changed after admission");
    expect(() => assertAdmittedDestination(admission, admission)).not.toThrow();
  });

  it("stats the file within the size limit and checks its record", async () => {
    const calls: [string, number | undefined][] = [];
    const ops = (
      found: EntityFileStat,
    ): Pick<FileOperations, "statEntityFile"> => ({
      statEntityFile: async (
        path: string,
        max?: number,
      ): Promise<EntityFileStat> => {
        calls.push([path, max]);
        return found;
      },
    });
    expect(
      await statAdmittedFile(
        ops(stat("image", "cover")),
        "image/cover.png",
        10,
        admission,
      ),
    ).toEqual(stat("image", "cover"));
    expect(calls).toEqual([["image/cover.png", 10]]);
    await expect(
      statAdmittedFile(
        ops(stat("image", "moved")),
        "image/cover.png",
        10,
        admission,
      ),
    ).rejects.toThrow("Directory import destination changed after admission");
  });
});

import { afterEach, describe, expect, it } from "bun:test";
import {
  fakeEntry,
  fakeStudio,
  fakeType,
} from "../../test/fixtures/fake-studio";
import {
  mountStudio,
  type MountedStudio,
} from "../../test/fixtures/mounted-studio";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";

/** What a record's page says of who made it. */

const { watch, settle } = watchRequests();
let studio: MountedStudio | undefined;
afterEach(async () => {
  await studio?.close();
  studio = undefined;
});

async function open(madeBy?: string): Promise<string> {
  studio = await mountStudio(
    new StudioApi({
      basePath: "/studio",
      fetch: watch(
        fakeStudio({
          types: [fakeType("note", "Note")],
          entries: [
            {
              ...fakeEntry("note", "intergov", { visibility: "shared" }),
              ...(madeBy && { madeBy }),
            },
          ],
        }),
      ),
    }),
    "/studio/entities/note/intergov",
  );
  await settle();
  return document.body.textContent;
}

describe("a record's page", () => {
  it("says who added the record", async () => {
    await open("Niels");

    const fact = document.querySelector('[data-studio-field="provenance"]');
    expect(fact?.textContent).toBe("Added byNiels");
  });

  it("says nothing of it when the brain was not told", async () => {
    expect(await open()).not.toContain("Added by");
  });
});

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
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
import { StudioApi } from "./api";

/** What the editor says of text that is held back from everyone. */

const { watch, settle } = watchRequests();
let studio: MountedStudio | undefined;
afterEach(async () => {
  await studio?.close();
  studio = undefined;
});

const notice = "Not on the site";
const steps =
  "set Visibility to Shared and save, then set it to Public and save again";

async function open(held: boolean, canPublish: boolean): Promise<string> {
  const type = fakeType("note", "Note");
  studio = await mountStudio(
    new StudioApi({
      basePath: "/studio",
      fetch: watch(
        fakeStudio({
          types: [
            { ...type, capabilities: { ...type.capabilities, canPublish } },
          ],
          entries: [
            {
              ...fakeEntry("note", "harvest", { visibility: "public" }),
              ...(held && { heldFromPublic: true }),
            },
          ],
        }),
      ),
    }),
    "/studio/entities/note/harvest",
  );
  await settle();
  return document.body.textContent;
}

describe("an entry the brain was to write", () => {
  it("says that what somebody wrote in it is not on the site, and how it gets there", async () => {
    const page = await open(true, true);
    expect(page).toContain(notice);
    expect(page).toContain(steps);
  });

  it("says so under the title, not below the save bar", async () => {
    await open(true, true);
    const style = document.createElement("style");
    style.textContent = await readStudioStylesheet();
    document.head.append(style);
    const editor = document.querySelector("[data-studio-editor]");
    const rowOf = (selector: string): string | undefined => {
      const part = [...(editor?.children ?? [])].find(
        (child) => child.matches(selector) || child.querySelector(selector),
      );
      return part && getComputedStyle(part).gridRow;
    };
    expect(rowOf("[data-studio-status=neutral]")).toBe("1");
    expect(rowOf("[data-studio-status=neutral]")).toBe(rowOf("h1"));
    expect(rowOf("[data-studio-save-bar]")).toBe("3");
  });

  it("names who can show it to somebody who may not", async () => {
    const page = await open(true, false);
    expect(page).toContain(notice);
    expect(page).toContain("An Admin can show it");
    expect(page).not.toContain(steps);
  });

  it("says nothing once it is an entry like any other", async () => {
    expect(await open(false, true)).not.toContain(notice);
  });
});

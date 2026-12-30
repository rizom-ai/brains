import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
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
import { StudioApi, type StudioWorkspaceInfo } from "./api";

/** What an address shows, through the mounted app. */

const { watch, settle } = watchRequests();
let studio: MountedStudio;
/** Whether the brain answers for its entries. */
let reachable: boolean;

const workspace = (id: string, label: string): StudioWorkspaceInfo => ({
  id: `rooms:${id}`,
  section: "brain",
  pluginId: "rooms",
  label,
  rendererName: "DeclarativeOperatorWorkspace",
  priority: 10,
  permission: "trusted",
  entityTypes: [],
});
const page = (id: string): object => ({
  id,
  data: {
    view: {
      title: id,
      blocks: [],
      primaryAction: {
        actionId: "invite",
        label: `Invite to ${id}`,
        input: {},
        form: {
          presentation: "disclosure",
          submitLabel: "Send",
          fields: [{ name: "person", label: "Person", type: "text" }],
        },
      },
    },
  },
});

beforeEach(async () => {
  reachable = true;
  studio = await mountStudio(
    new StudioApi({
      basePath: "/studio",
      fetch: watch(
        fakeStudio({
          types: [fakeType("note", "Note")],
          entries: [fakeEntry("note", "harbor", { title: "harbor" })],
          fields: [{ name: "title", label: "Title", widget: "string" }],
          workspaces: [
            workspace("crew", "Crew"),
            workspace("guests", "Guests"),
          ],
          answer: (url) => {
            if (url.pathname.endsWith("/workspace"))
              return Promise.resolve(
                Response.json({
                  workspace: page(url.searchParams.get("id") ?? ""),
                }),
              );
            if (url.pathname.endsWith("/api/entities") && !reachable)
              return Promise.resolve(
                Response.json({ error: "No answer" }, { status: 500 }),
              );
            return undefined;
          },
        }),
      ),
    }),
    "/studio/entities/note",
  );
  await settle();
});
afterEach(async () => {
  await studio.close();
});

async function open(path: string): Promise<void> {
  await act(async () => studio.history.push(path));
  await settle();
}
const text = (): string => document.body.textContent;
const crew = "/studio/workspaces/rooms%3Acrew";
const guests = "/studio/workspaces/rooms%3Aguests";

describe("an address that leads nowhere", () => {
  it.each([
    ["a page that does not exist", "/studio/nowhere"],
    [
      "a page not open to this person",
      "/studio/workspaces/admin%3Aadministration",
    ],
    ["entries not open to this person", "/studio/entities/secret"],
  ])("says so for %s, with a way back", async (_what, path) => {
    await open(crew);
    expect(text()).toContain("Invite to rooms:crew");
    await open(path);
    expect(text()).toContain("not found, or not open to you");
    expect(text()).not.toContain("Loading…");
    await studio.click("Open Studio");
    await settle();
    expect(text()).not.toContain("not found, or not open to you");
  });

  it("does the same when an entry was open before", async () => {
    await open("/studio/entities/note/harbor");
    await open("/studio/nowhere");
    expect(text()).toContain("not found, or not open to you");
    expect(document.querySelector("[data-studio-editor]")).toBeNull();
  });
});

describe("an address that asks for an action", () => {
  const formOf = (id: string): boolean =>
    [...document.querySelectorAll("[data-studio-workspace] *, main *")].some(
      (node) =>
        node.getAttribute("aria-expanded") === "true" &&
        node.textContent.includes(`Invite to ${id}`),
    );

  it("opens its form, and the address no longer asks", async () => {
    await open(`${crew}#action-invite`);
    expect(formOf("rooms:crew")).toBe(true);
    expect(studio.history.location.hash).toBe("");
  });

  it("opens it on the page that is open already, and each time", async () => {
    await open(crew);
    expect(formOf("rooms:crew")).toBe(false);
    await open(`${crew}#action-invite`);
    expect(formOf("rooms:crew")).toBe(true);
    await studio.click("Close");
    expect(formOf("rooms:crew")).toBe(false);
    await open(`${crew}#action-invite`);
    expect(formOf("rooms:crew")).toBe(true);
  });

  it("does not open the form of the next page", async () => {
    await open(`${crew}#action-invite`);
    await open(guests);
    expect(text()).toContain("Invite to rooms:guests");
    expect(formOf("rooms:guests")).toBe(false);
    await open(crew);
    expect(formOf("rooms:crew")).toBe(false);
  });
});

describe("an entry that could not be read", () => {
  it("stays said when only the rest of the address changes", async () => {
    reachable = false;
    await open("/studio/entities/note/harbor");
    expect(text()).toContain("No answer");
    await open("/studio/entities/note/harbor?from=home");
    expect(text()).toContain("No answer");
  });
});

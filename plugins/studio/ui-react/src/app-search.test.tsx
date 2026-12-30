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
import { StudioApi } from "./api";

/** The search fields of a collection and of a group, through the mounted app. */

const { watch, settle } = watchRequests();
let studio: MountedStudio;
let addresses: string[];

const types = [fakeType("note", "Note"), fakeType("post", "Post")];
const clients = {
  key: "clients",
  label: "Clients",
  field: "clients",
  types: ["note"],
};
const collection = "/studio/entities/note";
const group = "/studio/groups/clients?value=Acme";

beforeEach(async () => {
  studio = await mountStudio(
    new StudioApi({
      basePath: "/studio",
      fetch: watch(
        fakeStudio({
          types,
          entries: [fakeEntry("note", "harbor", { title: "harbor" })],
          answer: (url) => {
            if (url.pathname.endsWith("/api/types"))
              return Promise.resolve(
                Response.json({
                  types,
                  workspaces: [],
                  mediaCounts: {},
                  groupings: [clients],
                }),
              );
            if (url.pathname.includes("/groups/"))
              return Promise.resolve(
                Response.json({
                  entities: [],
                  values: [],
                  total: 0,
                  grouping: clients,
                }),
              );
            return undefined;
          },
        }),
      ),
    }),
    "/studio",
  );
  await settle();
  addresses = [];
  studio.history.subscribe(({ location }) => addresses.push(location.href));
});
afterEach(async () => {
  await studio.close();
});

async function open(path: string): Promise<void> {
  await act(async () => studio.history.push(path));
  await settle();
  addresses.length = 0;
}
const field = (): HTMLInputElement => {
  const input = document.querySelector<HTMLInputElement>(
    'input[aria-label="Search title or content"]',
  );
  if (!input) throw new Error(`No search field: ${document.body.textContent}`);
  return input;
};
/** Longer than a field sits still before it searches. */
async function pause(): Promise<void> {
  await act(async () => Bun.sleep(300));
  await settle();
}
const asked = (): string | null =>
  new URLSearchParams(studio.history.location.search).get("q");

describe.each([
  ["a collection", collection],
  ["a group", group],
])("the search field of %s", (_what, path) => {
  it("keeps the space after a word while someone types on", async () => {
    await open(path);
    await studio.input("Search title or content", "new ");
    await pause();
    expect(asked()).toBe("new");
    expect(field().value).toBe("new ");
    await studio.input("Search title or content", "new harbor");
    await pause();
    expect(asked()).toBe("new harbor");
    // One address for each search, however long the field sits still.
    await pause();
    expect(addresses).toHaveLength(2);
  });

  it("shows what the address asks for when that changes", async () => {
    await open(`${path}${path.includes("?") ? "&" : "?"}q=harbor`);
    expect(field().value).toBe("harbor");
    await act(async () => studio.history.push(path));
    await settle();
    expect(field().value).toBe("");
    await act(async () => studio.history.back());
    await settle();
    expect(field().value).toBe("harbor");
    await pause();
    expect(asked()).toBe("harbor");
  });
});

it("does not take a search along to the next collection", async () => {
  await open("/studio/entities/post");
  await open(collection);
  await studio.input("Search title or content", "harbor");
  await open("/studio/entities/post");
  await pause();
  expect(field().value).toBe("");
  expect(asked()).toBeNull();
});

import { describe, expect, it } from "bun:test";
import type { StudioWorkspaceInfo } from "./api";
import { ownPageHref } from "./own-page";

const page = (
  id: string,
  opens: StudioWorkspaceInfo["opens"],
): StudioWorkspaceInfo => ({
  id,
  pluginId: id,
  label: id,
  rendererName: "DeclarativeOperatorWorkspace",
  priority: 1,
  permission: "trusted",
  section: "library",
  entityTypes: [],
  ...(opens && { opens }),
});
const workspaces = [
  page("tasks:board", {
    entityType: "task",
    queryKey: "card",
    list: { view: "list" },
  }),
  page("dates:calendar", { entityType: "event", queryKey: "event" }),
  page("tools:other", undefined),
];
const href = (
  target: Parameters<typeof ownPageHref>[1],
  search = "",
): string | null => ownPageHref(workspaces, target, search, "/studio");

describe("where an entry and its list open", () => {
  it("opens an entry on the page its kind has", () => {
    expect(href({ kind: "entity", entityType: "task", id: "a b" })).toBe(
      "/studio/workspaces/tasks%3Aboard?card=a+b",
    );
    expect(href({ kind: "entity", entityType: "event", id: "fair" })).toBe(
      "/studio/workspaces/dates%3Acalendar?event=fair",
    );
    expect(href({ kind: "entity", entityType: "note", id: "n" })).toBeNull();
  });

  it("stays in the editor when that was asked for", () => {
    expect(
      href({ kind: "entity", entityType: "task", id: "a" }, "?in=editor"),
    ).toBeNull();
  });

  it("opens the list of a kind on its page where that is the list as well", () => {
    expect(href({ kind: "collection", entityType: "task" })).toBe(
      "/studio/workspaces/tasks%3Aboard?view=list",
    );
    expect(
      href(
        { kind: "collection", entityType: "task" },
        "?q=tide+table&status=done&visibility=shared",
      ),
    ).toBe(
      "/studio/workspaces/tasks%3Aboard?view=list&q=tide+table&status=done",
    );
    // Its page shows a month, not every event.
    expect(href({ kind: "collection", entityType: "event" })).toBeNull();
    expect(
      href({ kind: "collection", entityType: "task" }, "?mode=create"),
    ).toBeNull();
  });
});

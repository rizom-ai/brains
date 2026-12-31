import { createMockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { type StudioWorkspaceRegistration } from "@brains/plugins";

import { studioPlugin } from "./studio-plugins";
import {
  STUDIO_ACCOUNT_WORKSPACE,
  listBuiltInStudioWorkspaces,
} from "../src/account-workspace";

describe("Studio Account workspace declaration", () => {
  it("offers Appearance only to administrators of a Brain serving Dashboard", () => {
    const offered = (role: "admin" | "trusted", dashboard: boolean): boolean =>
      listBuiltInStudioWorkspaces(role, [], [], false, dashboard).some(
        (workspace) => workspace.id === "studio:appearance",
      );
    expect(offered("admin", true)).toBe(true);
    expect(offered("trusted", true)).toBe(false);
    expect(offered("admin", false)).toBe(false);
  });
  it("uses the explicit active-session Public floor and host renderer", () => {
    expect(STUDIO_ACCOUNT_WORKSPACE).toEqual({
      id: "studio:account",
      pluginId: "studio",
      label: "Account",
      rendererName: "StudioAccountWorkspace",
      priority: 0,
      permission: "public",
      entityTypes: [],
    });
    expect(listBuiltInStudioWorkspaces("public")).toEqual([
      {
        id: "studio:account",
        pluginId: "studio",
        label: "Account",
        description: "Your sign-in, devices and apps, and how Studio looks.",
        rendererName: "StudioAccountWorkspace",
        priority: 0,
        permission: "public",
        entityTypes: [],
        section: "settings",
      },
      {
        id: "studio:shared",
        pluginId: "studio",
        label: "Shared with me",
        description: "What others gave you to read.",
        rendererName: "StudioSharedWithMe",
        priority: 1,
        permission: "public",
        entityTypes: [],
        section: "library",
      },
    ]);
  });

  it("shelves Shared with me in Library for Public and Trusted readers, never Admins", () => {
    const shelf = (role: "admin" | "trusted" | "public"): string[] =>
      listBuiltInStudioWorkspaces(role)
        .filter((workspace) => workspace.section === "library")
        .map((workspace) => workspace.id);
    expect(shelf("public")).toEqual(["studio:shared"]);
    expect(shelf("trusted")).toEqual(["studio:shared"]);
    expect(shelf("admin")).toEqual([]);
  });

  it("offers registered connection types only to admins without assuming chat", () => {
    const connection = {
      kind: "connection" as const,
      id: "calendar",
      title: "Calendar",
      description: "Schedule events",
      guidance: "Sign in",
      group: "Work",
      limit: 1,
      fields: [{ kind: "secret" as const, key: "token", label: "Token" }],
    };
    const destinations = (
      role: "admin" | "trusted" | "public",
      chat: boolean,
    ): string[] =>
      listBuiltInStudioWorkspaces(role, chat ? [connection] : []).map(
        (workspace) => workspace.id,
      );
    expect(destinations("admin", true)).toContain("studio:connections");
    expect(
      listBuiltInStudioWorkspaces("admin", [], [], true).map((item) => item.id),
    ).toContain("studio:models");
    expect(
      listBuiltInStudioWorkspaces("trusted", [], [], true).map(
        (item) => item.id,
      ),
    ).not.toContain("studio:models");
    expect(destinations("admin", true)).not.toContain("studio:models");
    expect(
      listBuiltInStudioWorkspaces("admin", [connection]).at(-1)?.connections,
    ).toEqual([connection]);
    const provider = {
      ...connection,
      id: "ai-example",
      workspace: "models" as const,
    };
    const list = listBuiltInStudioWorkspaces(
      "admin",
      [connection, provider],
      [],
      true,
    );
    expect(list.find((w) => w.id === "studio:models")?.connections).toEqual([
      provider,
    ]);
    expect(
      list.find((w) => w.id === "studio:connections")?.connections,
    ).toEqual([connection]);
    expect(
      listBuiltInStudioWorkspaces("admin", [provider], [], true).map(
        (w) => w.id,
      ),
    ).not.toContain("studio:connections");
    expect(destinations("admin", false)).not.toContain("studio:connections");
    expect(destinations("trusted", true)).not.toContain("studio:connections");
    expect(destinations("public", true)).not.toContain("studio:connections");
  });

  it("offers only installed automation controls and only to admins", () => {
    const capability = {
      kind: "capability" as const,
      id: "digest",
      title: "Digest",
      group: "Work",
      description: "Send summaries",
      resume: "Starts tomorrow",
    };
    const list = (
      role: "admin" | "trusted" | "public",
    ): ReturnType<typeof listBuiltInStudioWorkspaces>[number] | undefined =>
      listBuiltInStudioWorkspaces(role, [], [capability]).find(
        (item) => item.id === "studio:capabilities",
      );
    expect(list("admin")).toMatchObject({
      permission: "admin",
      capabilities: [capability],
    });
    expect(list("trusted")).toBeUndefined();
    expect(list("public")).toBeUndefined();
    expect(
      listBuiltInStudioWorkspaces("admin").map(({ id }) => id),
    ).not.toContain("studio:capabilities");
  });
  it("cannot be replaced by an external registration", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    const plugin = studioPlugin();
    await plugin.register(shell);
    const registration: StudioWorkspaceRegistration = {
      id: "studio:account",
      pluginId: "external",
      label: "Imposter Account",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 0,
      permission: "public",
      accessHandler: () => true,
      dataProvider: async () => ({}),
    };

    expect(() =>
      shell.getStudioWorkspaceRegistry().register(registration),
    ).toThrow("reserved by the host");
  });
});

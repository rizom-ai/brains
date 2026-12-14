import { createMockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { type StudioWorkspaceRegistration } from "@brains/plugins";

import { studioPlugin } from "./studio-plugins";
import {
  STUDIO_ACCOUNT_WORKSPACE,
  listBuiltInStudioWorkspaces,
} from "../src/account-workspace";

describe("Studio Account workspace declaration", () => {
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
        rendererName: "StudioAccountWorkspace",
        priority: 0,
        permission: "public",
        entityTypes: [],
        section: "brain",
      },
    ]);
  });

  it("offers shared connections only to admins when chat is installed", () => {
    const destinations = (
      role: "admin" | "trusted" | "public",
      chat: boolean,
    ): string[] =>
      listBuiltInStudioWorkspaces(role, chat ? ["discord"] : []).map(
        (workspace) => workspace.id,
      );
    expect(destinations("admin", true)).toContain("studio:connections");
    expect(
      listBuiltInStudioWorkspaces("admin", ["mail"]).at(-1)?.connections,
    ).toEqual(["mail"]);
    expect(destinations("admin", false)).not.toContain("studio:connections");
    expect(destinations("trusted", true)).not.toContain("studio:connections");
    expect(destinations("public", true)).not.toContain("studio:connections");
  });

  it("offers only installed automation controls and only to admins", () => {
    const list = (
      role: "admin" | "trusted" | "public",
    ): ReturnType<typeof listBuiltInStudioWorkspaces>[number] | undefined =>
      listBuiltInStudioWorkspaces(role, [], ["faq-capture"]).find(
        (item) => item.id === "studio:capabilities",
      );
    expect(list("admin")).toMatchObject({
      permission: "admin",
      capabilities: ["faq-capture"],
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

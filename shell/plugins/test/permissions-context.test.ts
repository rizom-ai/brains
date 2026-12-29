import { createMockShell } from "../src/test/mock-shell";
import { describe, expect, it } from "bun:test";
import {
  PermissionService,
  EntityActionPermissionError,
} from "@brains/templates";
import { createEntityPluginContext } from "../src/entity/context";
import { createServicePluginContext } from "../src/service/context";

function createShellWithPublishPolicy(): ReturnType<typeof createMockShell> {
  const shell = createMockShell();
  shell.getPermissionService = (): PermissionService =>
    new PermissionService({
      entityActions: { "social-post": { publish: "admin" } },
    });
  return shell;
}

describe("plugin context permissions", () => {
  it("exposes entity action policy assertions to entity plugins", () => {
    const context = createEntityPluginContext(
      createShellWithPublishPolicy(),
      "social-media",
    );

    expect(() =>
      context.permissions.assertEntityActionAllowed("social-post", "publish", {
        userPermissionLevel: "trusted",
      }),
    ).toThrow(EntityActionPermissionError);

    expect(() =>
      context.permissions.assertEntityActionAllowed("social-post", "publish", {
        userPermissionLevel: "admin",
      }),
    ).not.toThrow();
  });

  it("exposes entity action policy assertions to service plugins", () => {
    const context = createServicePluginContext(
      createShellWithPublishPolicy(),
      "content-pipeline",
    );

    expect(() =>
      context.permissions.assertEntityActionAllowed("social-post", "publish", {
        userPermissionLevel: "trusted",
      }),
    ).toThrow(EntityActionPermissionError);

    expect(() =>
      context.permissions.assertEntityActionAllowed("social-post", "publish", {
        userPermissionLevel: "admin",
      }),
    ).not.toThrow();
  });

  it("passes the caller's groups to the policy", () => {
    const shell = createMockShell();
    shell.getPermissionService = (): PermissionService =>
      new PermissionService({
        entityActions: { note: { update: "admin" } },
        groupActions: { Team: { note: ["update"] } },
      });
    const context = createServicePluginContext(shell, "content-pipeline");

    expect(() =>
      context.permissions.assertEntityActionAllowed("note", "update", {
        userPermissionLevel: "trusted",
        groups: ["Team"],
      }),
    ).not.toThrow();
    expect(() =>
      context.permissions.assertEntityActionAllowed("note", "update", {
        userPermissionLevel: "trusted",
      }),
    ).toThrow(EntityActionPermissionError);
  });
});

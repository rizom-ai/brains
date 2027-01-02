import { beforeEach, describe, expect, it, mock, type Mock } from "bun:test";
import type {
  AuthIdentityAccessResolution,
  AuthPrincipal,
} from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/templates";
import { resolveChannelIdentity, type ChannelIdentityAccess } from "../src";

let resolveIdentityAccess:
  Mock<ChannelIdentityAccess["resolveIdentityAccess"]> | undefined;

/**
 * The lookup under test takes its auth dependency as a parameter, so this is a
 * plain object rather than a replaced module: mock.module is for genuinely
 * external packages, and using it on an internal one made the suites depend on
 * which test file imported the module first.
 */
function identityAccess(): ChannelIdentityAccess | undefined {
  return resolveIdentityAccess ? { resolveIdentityAccess } : undefined;
}

function principal(overrides: Partial<AuthPrincipal> = {}): AuthPrincipal {
  return {
    userId: "usr_mira",
    personId: "per_mira",
    displayName: "Mira",
    role: "trusted",
    status: "active",
    permissionLevel: "trusted",
    isAnchor: true,
    ...overrides,
  };
}

function answering(
  resolution: AuthIdentityAccessResolution,
): Mock<ChannelIdentityAccess["resolveIdentityAccess"]> {
  return mock(async () => resolution);
}

function createPermissions(
  level: UserPermissionLevel = "public",
  anchor = false,
): {
  getUserLevel: Mock<() => UserPermissionLevel>;
  isAnchor: Mock<() => boolean>;
} {
  return {
    getUserLevel: mock(() => level),
    isAnchor: mock(() => anchor),
  };
}

describe("resolveChannelIdentity", () => {
  beforeEach(() => {
    resolveIdentityAccess = undefined;
  });

  it("uses the linked principal's level, anchor flag, and canonical id", async () => {
    resolveIdentityAccess = answering({
      state: "resolved",
      principal: principal({ canonicalId: "user:mira" }),
    });
    const permissions = createPermissions("public");

    const resolution = await resolveChannelIdentity(
      permissions,
      "discord",
      "user-789",
      { channelId: "channel-123" },
      identityAccess(),
    );

    expect(resolveIdentityAccess).toHaveBeenCalledWith({
      type: "discord",
      subject: "user-789",
    });
    expect(resolution.permissionLevel).toBe("trusted");
    expect(resolution.isAnchor).toBe(true);
    expect(resolution.principal?.canonicalId).toBe("user:mira");
    expect(permissions.getUserLevel).not.toHaveBeenCalled();
  });

  it("lets a connected account downgrade a config-granted level", async () => {
    resolveIdentityAccess = answering({
      state: "resolved",
      principal: principal({
        userId: "usr_member",
        role: "public",
        permissionLevel: "public",
        isAnchor: false,
      }),
    });
    const permissions = createPermissions("admin", true);

    const resolution = await resolveChannelIdentity(
      permissions,
      "discord",
      "anchor-user",
      { channelId: "channel-123" },
      identityAccess(),
    );

    expect(resolution.permissionLevel).toBe("public");
    expect(resolution.isAnchor).toBe(false);
  });

  it("denies known inactive bindings before the permission-rule fallback", async () => {
    resolveIdentityAccess = answering({ state: "denied" });
    const permissions = createPermissions("trusted", true);

    const resolution = await resolveChannelIdentity(
      permissions,
      "discord",
      "trusted-user",
      { channelId: "channel-123" },
      identityAccess(),
    );

    expect(resolution.permissionLevel).toBe("public");
    expect(resolution.isAnchor).toBe(false);
    expect(resolution.principal).toBeUndefined();
    expect(permissions.getUserLevel).not.toHaveBeenCalled();
  });

  it("falls back to permission rules for unbound identities", async () => {
    resolveIdentityAccess = answering({ state: "unbound" });
    const permissions = createPermissions("trusted", true);

    const resolution = await resolveChannelIdentity(
      permissions,
      "discord",
      "trusted-user",
      { channelId: "channel-123" },
      identityAccess(),
    );

    expect(resolution.permissionLevel).toBe("trusted");
    expect(resolution.isAnchor).toBe(true);
    expect(resolution.principal).toBeUndefined();
    expect(permissions.getUserLevel).toHaveBeenCalledWith(
      "discord",
      "trusted-user",
      { channelId: "channel-123" },
    );
  });

  it("falls back to permission rules when no auth service is mounted", async () => {
    const permissions = createPermissions("admin", true);

    const resolution = await resolveChannelIdentity(
      permissions,
      "discord",
      "anchor-user",
      { channelId: "channel-123" },
      identityAccess(),
    );

    expect(resolution.permissionLevel).toBe("admin");
    expect(resolution.isAnchor).toBe(true);
  });

  it("resolves an attached Slack member to its principal", async () => {
    resolveIdentityAccess = answering({
      state: "resolved",
      principal: principal({ permissionLevel: "admin", role: "admin" }),
    });
    const permissions = createPermissions("public");

    const resolution = await resolveChannelIdentity(
      permissions,
      "slack",
      "U123ABC",
      { channelId: "C123" },
      identityAccess(),
    );

    expect(resolveIdentityAccess).toHaveBeenCalledWith({
      type: "slack",
      subject: "U123ABC",
    });
    expect(resolution.permissionLevel).toBe("admin");
    expect(resolution.principal?.userId).toBe("usr_mira");
    expect(permissions.getUserLevel).not.toHaveBeenCalled();
  });

  it("drops a revoked Slack binding to public before the permission rules", async () => {
    resolveIdentityAccess = answering({ state: "denied" });
    const permissions = createPermissions("trusted");

    const resolution = await resolveChannelIdentity(
      permissions,
      "slack",
      "U123ABC",
      { channelId: "C123" },
      identityAccess(),
    );

    expect(resolution.permissionLevel).toBe("public");
    expect(resolution.isAnchor).toBe(false);
    expect(permissions.getUserLevel).not.toHaveBeenCalled();
  });

  it("falls back to permission rules for an unbound Slack member", async () => {
    resolveIdentityAccess = answering({ state: "unbound" });
    const permissions = createPermissions("trusted");

    const resolution = await resolveChannelIdentity(
      permissions,
      "slack",
      "U123ABC",
      { channelId: "C123" },
      identityAccess(),
    );

    expect(resolution.permissionLevel).toBe("trusted");
    expect(permissions.getUserLevel).toHaveBeenCalledWith("slack", "U123ABC", {
      channelId: "C123",
    });
  });
});

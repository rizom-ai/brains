import type { Plugin } from "@brains/plugins";
import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type {
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";

import {
  actionRequest,
  administrationTab,
  adminActor,
  captureAdminWorkspaces,
  findAction,
  resultField,
  trustedActor,
} from "./studio-workspace-test-helpers";

const authPlugins: Plugin[] = [];

afterEach(async () => {
  setSystemTime();
  for (const plugin of authPlugins.splice(0)) await plugin.shutdown?.();
});

function actorFor(
  base: StudioWorkspaceActor,
  user: { userId: string },
): StudioWorkspaceActor {
  return {
    ...base,
    userId: user.userId,
    actor: { kind: "user", userId: user.userId },
  };
}

function findById(value: unknown, id: string): unknown {
  if (value === null || typeof value !== "object") return undefined;
  if (
    Reflect.get(value, "id") === id &&
    typeof Reflect.get(value, "type") === "string"
  ) {
    return value;
  }
  for (const child of Object.values(value)) {
    const result = findById(child, id);
    if (result !== undefined) return result;
  }
  return undefined;
}

function formFields(value: unknown): unknown[] {
  if (value === null || typeof value !== "object") return [];
  const form = Reflect.get(value, "form");
  if (form === null || typeof form !== "object") return [];
  const fields = Reflect.get(form, "fields");
  return Array.isArray(fields) ? fields : [];
}

function formFieldNames(value: unknown): string[] {
  return formFields(value).flatMap((field) => {
    if (field === null || typeof field !== "object") return [];
    const name = Reflect.get(field, "name");
    return typeof name === "string" ? [name] : [];
  });
}

function formField(value: unknown, name: string): unknown {
  return formFields(value).find(
    (field) =>
      field !== null &&
      typeof field === "object" &&
      Reflect.get(field, "name") === name,
  );
}

function findRowForPerson(value: unknown, displayName: string): unknown {
  if (value === null || typeof value !== "object") return undefined;
  if (
    Reflect.get(value, "title") === displayName &&
    typeof Reflect.get(value, "id") === "string"
  ) {
    return value;
  }
  for (const child of Object.values(value)) {
    const result = findRowForPerson(child, displayName);
    if (result !== undefined) return result;
  }
  return undefined;
}

describe("Administration Invitations tab", () => {
  it("preserves the invitation lifecycle without retaining setup URLs", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    shell.getChannelRegistry().registerDescriptor("test", {
      type: "manual-test",
      displayName: "Manual test",
      subjectLabel: "Manual address",
      manualDelivery: true,
    });
    shell.getChannelRegistry().registerDescriptor("test", {
      type: "failing-auto",
      displayName: "Failing automatic test",
      subjectLabel: "Automatic address",
    });
    shell.getChannelRegistry().registerDeliveryProvider("test", {
      channelType: "failing-auto",
      isAvailable: async () => true,
      send: async () => ({ status: "failed", failureCode: "test-failure" }),
    });
    shell.getChannelRegistry().finalize();
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-admin-invitations-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);
    const service = authServiceOf(shell.getAuthRegistry());
    const admin = await service.createUser({
      displayName: "Ada Admin",
      role: "admin",
    });
    const trusted = await service.createUser({
      displayName: "Tess Trusted",
      role: "trusted",
    });
    const actor = actorFor(adminActor, admin);
    const deniedActor = actorFor(trustedActor, trusted);

    const workspace = administrationTab(
      await captureAdminWorkspaces(shell),
      "invitations",
    );
    expect(workspace).toMatchObject({
      id: "admin:administration",
      pluginId: "admin",
      rendererName: "DeclarativeOperatorWorkspace",
      permission: "admin",
      urlQuery: true,
    });
    expect(await workspace.accessHandler(actor)).toBe(true);
    expect(await workspace.accessHandler(deniedActor)).toBe(false);

    const initial = await workspace.dataProvider(actor);
    expect(initial).toMatchObject({
      view: {
        title: "People",
        primaryAction: {
          actionId: "create-invitation",
          label: "Add a person",
          form: { presentation: "disclosure" },
        },
        blocks: [{ type: "tabs", defaultTab: "invitations" }],
      },
    });
    expect(initial).not.toHaveProperty("view.status");
    expect(findById(initial, "invitations")).toMatchObject({
      type: "detail",
      master: { type: "list", items: [] },
    });
    expect(findById(initial, "invitation-filters")).toMatchObject({
      type: "query",
      controls: [{ key: "state" }],
    });
    expect(findById(initial, "invitation-filters")).not.toHaveProperty(
      "pagination",
    );
    expect(findById(initial, "invitation-delivery")).toMatchObject({
      presentation: "disclosure",
      label: "Delivery capabilities",
    });
    expect(findAction(initial, "Invite peer person")).toBeDefined();
    const reviewPerson = async (
      displayName: string,
      state = "pending",
    ): Promise<unknown> => {
      const id = (await service.listAdminUsers()).find(
        (user) => user.displayName === displayName,
      )?.invitation?.id;
      if (!id) throw new Error(`Missing invitation for ${displayName}`);
      return workspace.dataProvider(actor, { state, selected: id });
    };
    const create = findAction(initial, "Add a person");
    expect(create).toMatchObject({
      actionId: "create-invitation",
      form: {
        presentation: "disclosure",
        submitLabel: "Create invitation",
      },
    });
    expect(formFieldNames(create)).not.toContain("peerId");
    // Adding a person and inviting a peer deliver the invitation the same way.
    const roleOptions = [
      { value: "trusted", label: "Trusted" },
      { value: "admin", label: "Admin" },
    ];
    const deliveryFields = [
      {
        name: "deliveryType",
        label: "Delivery channel",
        control: "select",
        required: true,
        options: [
          { value: "failing-auto", label: "Failing automatic test" },
          { value: "manual-test", label: "Manual test" },
        ],
      },
      {
        name: "deliverySubject",
        label: "Delivery destination",
        control: "text",
        required: true,
        labelBy: {
          field: "deliveryType",
          values: [
            { value: "failing-auto", label: "Automatic address" },
            { value: "manual-test", label: "Manual address" },
          ],
        },
      },
      {
        name: "deliveryLabel",
        label: "Delivery label (optional)",
        control: "text",
        required: false,
        hint: "A name to show instead of the address, such as 'Work email'.",
      },
      {
        name: "deliveryMode",
        label: "Delivery mode",
        control: "select",
        required: true,
        hint: "Automatic sends the invitation for you; manual gives you the link to pass on, then you confirm it was delivered.",
        options: [
          {
            value: "automatic",
            label: "Automatic (Failing automatic test only)",
          },
          { value: "manual", label: "Manual (Manual test only)" },
        ],
      },
    ];
    expect(formFields(create)).toEqual([
      {
        name: "displayName",
        label: "Display name",
        control: "text",
        required: true,
      },
      {
        name: "role",
        label: "Role",
        control: "select",
        required: true,
        hint: "For a reader, choose Public. Share individual items after they set up a passkey.",
        options: [{ value: "public", label: "Public" }, ...roleOptions],
      },
      ...deliveryFields,
    ]);
    expect(formFields(findAction(initial, "Invite peer person"))).toEqual([
      {
        name: "peerId",
        label: "External peer ID",
        control: "text",
        required: true,
      },
      {
        name: "displayName",
        label: "Display name",
        control: "text",
        required: true,
      },
      {
        name: "role",
        label: "Local role",
        control: "select",
        required: true,
        options: roleOptions,
      },
      ...deliveryFields,
    ]);
    expect(create).toMatchObject({
      result: {
        title: "Invitation setup",
        fields: [
          { name: "status", label: "Status" },
          {
            name: "setupUrl",
            label: "Single-use setup URL",
            copyable: true,
            sensitive: true,
          },
          { name: "expiresAt", label: "Expires" },
        ],
      },
    });
    expect(formField(create, "deliverySubject")).toMatchObject({
      label: "Delivery destination",
      labelBy: {
        field: "deliveryType",
        values: [
          { value: "failing-auto", label: "Automatic address" },
          { value: "manual-test", label: "Manual address" },
        ],
      },
    });

    if (create === null || typeof create !== "object") {
      throw new Error("Expected create control");
    }
    const created = await workspace.actionHandler?.(
      actionRequest(create, {
        idempotencyKey: Reflect.get(
          Reflect.get(create, "input"),
          "idempotencyKey",
        ),
        displayName: "Grace Hopper",
        role: "trusted",
        deliveryType: "manual-test",
        deliverySubject: "grace@example.test",
        deliveryLabel: "Grace",
        deliveryMode: "manual",
      }),
      actor,
    );
    const setupUrl = resultField(created, "setupUrl");
    if (typeof setupUrl !== "string") throw new Error("Expected setup URL");
    expect(setupUrl).toContain("token=");
    expect(resultField(created, "status")).toContain("Manual delivery");
    expect(resultField(created, "status")).toContain(
      "Review → Confirm delivered",
    );
    expect(resultField(created, "status")).toContain(
      "can’t register until you confirm",
    );

    const expiresAt = resultField(created, "expiresAt");
    if (typeof expiresAt !== "string") {
      throw new Error("Expected invitation expiry");
    }
    setSystemTime(new Date(expiresAt));
    await service.listAdminUsers();
    setSystemTime();
    const expired = await reviewPerson("Grace Hopper", "history");
    expect(findRowForPerson(expired, "Grace Hopper")).toMatchObject({
      description: "Trusted · Expired",
    });
    const expiredResend = findAction(expired, "Resend");
    expect(expiredResend).toBeDefined();
    expect(findAction(expired, "Cancel")).toBeUndefined();
    await workspace.actionHandler?.(actionRequest(expiredResend), actor);

    const afterCreate = await workspace.dataProvider(actor);
    const failingCreate = findAction(afterCreate, "Add a person");
    if (failingCreate === null || typeof failingCreate !== "object") {
      throw new Error("Expected create control");
    }
    const failed = await workspace.actionHandler?.(
      actionRequest(failingCreate, {
        idempotencyKey: Reflect.get(
          Reflect.get(failingCreate, "input"),
          "idempotencyKey",
        ),
        displayName: "Failed Delivery",
        role: "public",
        deliveryType: "failing-auto",
        deliverySubject: "failed@example.test",
        deliveryMode: "automatic",
      }),
      actor,
    );
    expect(resultField(failed, "status")).toContain("delivery failed");
    const failedView = await reviewPerson("Failed Delivery");
    const retry = findAction(failedView, "Retry");
    expect(retry).toBeDefined();
    await workspace.actionHandler?.(actionRequest(retry), actor);

    const pending = await reviewPerson("Grace Hopper");
    expect(JSON.stringify(pending)).not.toContain(setupUrl);
    expect(JSON.stringify(pending)).toContain(
      "Confirm delivered so they can register",
    );
    expect(findById(pending, "invitations")).toMatchObject({
      type: "detail",
      open: { title: "Grace Hopper" },
    });
    expect(findRowForPerson(pending, "Grace Hopper")).toMatchObject({
      title: "Grace Hopper",
      description: "Trusted · Manual delivery pending",
      metadata: ["Grace", expect.any(String)],
      links: [{ label: "Review", target: { kind: "detail" } }],
    });
    const confirm = findAction(pending, "Confirm delivered");
    expect(confirm).toBeDefined();
    await workspace.actionHandler?.(actionRequest(confirm), actor);
    expect(
      (await service.listAdminUsers()).find(
        (user) => user.displayName === "Grace Hopper",
      )?.invitation?.state,
    ).toBe("sent");

    const sent = await reviewPerson("Grace Hopper");
    const resend = findAction(sent, "Resend");
    expect(resend).toBeDefined();
    const resent = await workspace.actionHandler?.(
      actionRequest(resend),
      actor,
    );
    expect(typeof resultField(resent, "setupUrl")).toBe("string");

    const resentView = await reviewPerson("Grace Hopper");
    const cancel = findAction(resentView, "Cancel");
    const prepared = await workspace.actionHandler?.(
      actionRequest(cancel, undefined, { mode: "prepare" }),
      actor,
    );
    expect(resultField(prepared, "kind")).toBe("prepared-confirmation");
    const token = resultField(prepared, "token");
    if (typeof token !== "string") throw new Error("Expected cancel token");
    await workspace.actionHandler?.(
      actionRequest(cancel, undefined, { mode: "execute", token }),
      actor,
    );

    const history = await reviewPerson("Grace Hopper", "history");
    expect(findById(history, "invitations")).toMatchObject({
      type: "detail",
      master: {
        type: "list",
        items: [{ title: "Grace Hopper", description: "Trusted · Cancelled" }],
      },
      open: { title: "Grace Hopper" },
    });
    expect(findAction(history, "Cancel")).toBeUndefined();
    expect(findAction(history, "Resend")).toBeUndefined();
    const gone = await workspace.dataProvider(actor, {
      selected: "missing-invitation",
    });
    expect(findById(gone, "invitations")).toMatchObject({
      open: { forId: "missing-invitation", title: "Invitation unavailable" },
    });
    const historyRow = findRowForPerson(history, "Grace Hopper");
    if (!historyRow || typeof historyRow !== "object")
      throw new Error("Missing history row");
    const deepLink = await workspace.dataProvider(actor, {
      state: "history",
      selected: Reflect.get(historyRow, "id"),
      offset: 100,
    });
    expect(findById(deepLink, "invitations")).toMatchObject({
      master: { items: [] },
      open: { title: "Grace Hopper" },
    });
    expect(findById(deepLink, "invitation-filters")).toMatchObject({
      pagination: { offset: 100, total: 1 },
    });

    const audit = await service.listAuditEvents();
    for (const action of [
      "auth.invitation.created",
      "auth.invitation.manual_delivery_confirmed",
      "auth.invitation.resent",
      "auth.invitation.cancelled",
    ]) {
      expect(audit.find((event) => event.action === action)?.actorUserId).toBe(
        admin.userId,
      );
    }
  });

  it("still offers Confirm delivered for a link handed over before a restart", async () => {
    const storageDir = await createTempDataDir("brains-admin-handed-over-");
    const start = async (): Promise<{
      service: ReturnType<typeof authServiceOf>;
      workspace: StudioWorkspaceRegistration;
      stop: () => Promise<void>;
    }> => {
      const shell = createMockShell({ domain: "brain.test" });
      shell.getChannelRegistry().registerDescriptor("test", {
        type: "manual-test",
        displayName: "Manual test",
        subjectLabel: "Manual address",
        manualDelivery: true,
      });
      shell.getChannelRegistry().finalize();
      const auth = authServicePlugin({ storageDir });
      authPlugins.push(auth);
      await auth.register(shell);
      return {
        service: authServiceOf(shell.getAuthRegistry()),
        workspace: administrationTab(
          await captureAdminWorkspaces(shell),
          "invitations",
        ),
        stop: async (): Promise<void> => {
          authPlugins.splice(authPlugins.indexOf(auth), 1);
          await auth.shutdown?.();
        },
      };
    };

    const before = await start();
    const actor = actorFor(
      adminActor,
      await before.service.createUser({
        displayName: "Ada Admin",
        role: "admin",
      }),
    );
    const create = findAction(
      await before.workspace.dataProvider(actor),
      "Add a person",
    );
    if (create === null || typeof create !== "object") {
      throw new Error("Expected create control");
    }
    const created = await before.workspace.actionHandler?.(
      actionRequest(create, {
        idempotencyKey: "nina",
        displayName: "Nina Simone",
        role: "trusted",
        deliveryType: "manual-test",
        deliverySubject: "nina@example.test",
        deliveryMode: "manual",
      }),
      actor,
    );
    const setupUrl = resultField(created, "setupUrl");
    if (typeof setupUrl !== "string") throw new Error("Expected setup URL");
    await before.stop();

    const after = await start();
    const opensHerLink = async (): Promise<number> => {
      const token = new URL(setupUrl).searchParams.get("token") ?? "";
      const options = await after.service.handleRequest(
        new Request(
          `https://brain.test/webauthn/register/options?setup_token=${encodeURIComponent(token)}`,
          { method: "POST", body: "{}" },
        ),
      );
      return options.status;
    };
    expect(await opensHerLink()).toBe(400);
    const invitationId = (await after.service.listAdminUsers()).find(
      (user) => user.displayName === "Nina Simone",
    )?.invitation?.id;
    const review = async (): Promise<unknown> =>
      after.workspace.dataProvider(actor, {
        state: "pending",
        selected: invitationId,
      });
    const confirm = findAction(await review(), "Confirm delivered");
    expect(confirm).toBeDefined();

    await after.workspace.actionHandler?.(actionRequest(confirm), actor);

    expect(await opensHerLink()).toBe(200);
    expect(findAction(await review(), "Confirm delivered")).toBeUndefined();
  });
});

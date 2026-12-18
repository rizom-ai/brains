import { afterEach, describe, expect, it } from "bun:test";
import { notificationsSendContract, toSdkError } from "@brains/contracts";
import {
  createPluginHarness,
  type PluginTestHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  type ChannelDeliveryInput,
  type ChannelDeliveryProvider,
  type ChannelDeliveryResult,
  type Plugin,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import type { NotificationsConfigInput } from "../src";
import { notificationsPlugin } from "./notifications-plugin";

const harnesses: PluginTestHarness<Plugin>[] = [];
afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
});

const admin = (): StudioWorkspaceActor => ({
  interfaceType: "studio",
  userId: "owner",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
});

const signal = (): AbortSignal => new AbortController().signal;

interface Fixture {
  workspace: StudioWorkspaceRegistration;
  sent: ChannelDeliveryInput[];
  view(): Promise<string>;
  act(actionId: string, input?: unknown): Promise<unknown>;
  alert(): Promise<unknown>;
}

/**
 * The notifications plugin in a brain with Studio and an email transport,
 * and, when asked, a Matrix one.
 */
async function fixture(
  config: NotificationsConfigInput = {},
  options: {
    email?: boolean;
    matrix?: boolean;
    send?: () => Promise<ChannelDeliveryResult>;
  } = {},
): Promise<Fixture> {
  const harness = createPluginHarness<Plugin>({
    logContext: "notifications-studio-test",
  });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  const registry = shell.getChannelRegistry();
  const sent: ChannelDeliveryInput[] = [];
  const transport = (channelType: string): ChannelDeliveryProvider => ({
    channelType,
    isAvailable: async (): Promise<boolean> => true,
    send: async (
      input: ChannelDeliveryInput,
    ): Promise<ChannelDeliveryResult> => {
      sent.push(input);
      return options.send ? options.send() : { status: "sent" };
    },
  });
  if (options.email !== false) {
    registry.registerDescriptor("email-transport", {
      type: "email",
      displayName: "Email",
      subjectLabel: "Email address",
    });
    registry.registerDeliveryProvider("email-transport", transport("email"));
  }
  if (options.matrix) {
    registry.registerDescriptor("chat", {
      type: "matrix",
      displayName: "Matrix",
      subjectLabel: "Matrix user ID",
    });
    registry.registerDeliveryProvider("chat", transport("matrix"));
  }
  const { registered: workspaces } = recordStudioWorkspaces(shell);
  const plugin = notificationsPlugin(config);
  await harness.installPlugin(plugin);
  await harness.finalizeRegistration();
  const workspace = workspaces.find(
    (registered) => registered.label === "Notifications",
  );
  if (!workspace) throw new Error("No Notifications workspace");
  return {
    workspace,
    sent,
    view: async (): Promise<string> =>
      JSON.stringify(await workspace.dataProvider(admin(), {}, signal())),
    act: async (actionId, input = {}): Promise<unknown> => {
      if (!workspace.actionHandler) throw new Error("No actions");
      return workspace.actionHandler({ actionId, input }, admin(), signal());
    },
    alert: () =>
      harness.sendMessage(notificationsSendContract.name, {
        title: "New contact request",
        body: "A contact request is saved.",
      }),
  };
}

/** The message an action fails with; fails the test if it succeeds. */
async function refusal(promise: Promise<unknown>): Promise<string> {
  const outcome = await promise.then(
    () => "succeeded",
    (error: unknown) => toSdkError(error).toJSON().message,
  );
  expect(outcome).not.toBe("succeeded");
  return outcome;
}

describe("where alerts go, in Studio", () => {
  it("is a workspace under Brain, for admins only", async () => {
    const { workspace } = await fixture();

    expect(workspace).toMatchObject({
      label: "Notifications",
      section: "brain",
      permission: "admin",
    });
  });

  it("shows the configured address while none is set in Studio", async () => {
    const { view } = await fixture({
      defaultRecipient: { type: "email", address: "ops@example.com" },
    });

    const shown = await view();
    expect(shown).toContain("ops@example.com");
    expect(shown).toContain("From the brain's configuration");
  });

  it("warns that alerts are not delivered while no address is set", async () => {
    const { view, alert } = await fixture();

    expect(await view()).toContain("No address is set");
    expect(await alert()).toEqual({
      status: "failed",
      failure: "recipient-missing",
    });
  });

  it("sends alerts to an address set in Studio, over the configured one", async () => {
    const { act, alert, sent, view } = await fixture({
      defaultRecipient: { type: "email", address: "ops@example.com" },
    });

    await act("set-recipient", { type: "email", address: "me@example.com" });

    expect(await alert()).toEqual({ status: "sent" });
    expect(sent.map((delivery) => delivery.recipient)).toEqual([
      "me@example.com",
    ]);
    const shown = await view();
    expect(shown).toContain("me@example.com");
    expect(shown).toContain("Set in Studio");
  });

  it("still sends to a recipient a sender names itself", async () => {
    const { act, harness, sent } = await withHarness();

    await act("set-recipient", { type: "email", address: "me@example.com" });
    await harness.sendMessage(notificationsSendContract.name, {
      recipient: { type: "email", address: "invitee@example.com" },
      title: "Set up your Rover",
      body: "Open the setup link.",
    });

    expect(sent[0]?.recipient).toBe("invitee@example.com");
  });

  it("goes back to the configured address when the Studio one is removed", async () => {
    const { act, alert, sent, view } = await fixture({
      defaultRecipient: { type: "email", address: "ops@example.com" },
    });
    await act("set-recipient", { type: "email", address: "me@example.com" });

    await act("clear-recipient");

    await alert();
    expect(sent[0]?.recipient).toBe("ops@example.com");
    expect(await view()).toContain("From the brain's configuration");
  });

  it("sends to a Matrix user when one is chosen", async () => {
    const { act, alert, sent } = await fixture({}, { matrix: true });

    await act("set-recipient", {
      type: "matrix",
      address: "@mira:brain.example.com",
    });

    expect(await alert()).toEqual({ status: "sent" });
    expect(sent[0]?.recipient).toBe("@mira:brain.example.com");
  });

  it("offers only the channels a transport can deliver to", async () => {
    const { view } = await fixture();

    const shown = await view();
    expect(shown).toContain("Email address");
    expect(shown).not.toContain("Matrix user ID");
  });

  it("refuses an address that is not one", async () => {
    const { act, view } = await fixture();

    expect(
      await refusal(
        act("set-recipient", { type: "email", address: "not-an-address" }),
      ),
    ).toBe("That is not an email address.");
    expect(
      await refusal(act("set-recipient", { type: "matrix", address: "mira" })),
    ).toBe("This brain cannot deliver alerts to that channel.");
    expect(await view()).toContain("No address is set");
  });

  it("refuses a Matrix id that is not a full user id", async () => {
    const { act } = await fixture({}, { matrix: true });

    expect(
      await refusal(act("set-recipient", { type: "matrix", address: "mira" })),
    ).toBe("That is not a Matrix user ID, such as @name:example.org.");
  });

  it("sends a test alert to the current address", async () => {
    const { act, sent } = await fixture({
      defaultRecipient: { type: "email", address: "ops@example.com" },
    });

    expect(await act("send-test")).toEqual({ sent: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      recipient: "ops@example.com",
      subject: "Test alert from your brain",
    });
  });

  it("says why a test alert was not delivered", async () => {
    const { act } = await fixture(
      { defaultRecipient: { type: "email", address: "ops@example.com" } },
      {
        send: async () => ({
          status: "failed",
          failureCode: "resend_validation_error",
        }),
      },
    );

    expect(await refusal(act("send-test"))).toBe(
      "The test alert was not delivered (resend_validation_error).",
    );
  });

  it("refuses a test alert while no address is set", async () => {
    const { act } = await fixture();

    expect(await refusal(act("send-test"))).toBe("Set an address first.");
  });

  it("removes a Studio address when none is configured", async () => {
    const { act, view } = await fixture();
    await act("set-recipient", { type: "email", address: "me@example.com" });

    expect(await view()).toContain("Remove address");
    await act("clear-recipient");

    expect(await view()).toContain("No address is set");
  });

  it("says so when no channel can carry alerts", async () => {
    const { act, view } = await fixture(
      { defaultRecipient: { type: "email", address: "ops@example.com" } },
      { email: false },
    );

    const shown = await view();
    expect(shown).toContain("No channel that can carry alerts");
    expect(shown).toContain("Nothing can deliver to this address right now");
    expect(
      await refusal(
        act("set-recipient", { type: "email", address: "me@example.com" }),
      ),
    ).toBe("This brain cannot deliver alerts to that channel.");
  });
});

/** A fixture that also hands back its harness, to send as other plugins do. */
async function withHarness(): Promise<
  Fixture & { harness: PluginTestHarness<Plugin> }
> {
  const state = await fixture();
  const harness = harnesses.at(-1);
  if (!harness) throw new Error("No harness");
  return { ...state, harness };
}

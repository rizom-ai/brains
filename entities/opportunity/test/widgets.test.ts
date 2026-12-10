import { describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import {
  SYSTEM_CHANNELS,
  dashboardWidgetRegisterContract,
  type UserPermissionLevel,
} from "@brains/plugins";
import { opportunityPlugin } from "./opportunity-plugin";

interface Registration {
  id: string;
  dataProvider(input: {
    caller: {
      actor: { id: string };
      permission: UserPermissionLevel;
      isAnchor: boolean;
    } | null;
    signal: AbortSignal;
  }): Promise<unknown>;
}

function isRegistration(value: unknown): value is Registration {
  return (
    typeof value === "object" &&
    value !== null &&
    "dataProvider" in value &&
    typeof value.dataProvider === "function"
  );
}

function inDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// The Dashboard shows what is due and what we wait on, to admins, who see restricted records.
describe("the pipeline widgets", () => {
  it("show due and submitted opportunities to an admin", async () => {
    const harness = createPluginHarness({
      dataDir: "/tmp/test-opportunity-widgets",
    });
    const registered: Registration[] = [];
    harness
      .getMockShell()
      .getMessageBus()
      .subscribe(dashboardWidgetRegisterContract.name, async (message) => {
        if (isRegistration(message.payload)) registered.push(message.payload);
        return { success: true };
      });
    await harness.installPlugin(opportunityPlugin());
    await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {});
    const records = [
      { id: "due-call", status: "in", deadline: inDays(5) },
      {
        id: "sent-grant",
        status: "submitted",
        submittedAt: inDays(-20),
        decisionBy: inDays(40),
      },
    ];
    for (const { id, ...dates } of records) {
      await harness.getEntityService().createEntity({
        entity: {
          id,
          entityType: "opportunity",
          content: "Why it fits.",
          metadata: { title: id, kind: "grant", applicant: "bv", ...dates },
          visibility: "restricted",
        },
      });
    }
    const widget = (id: string): Registration => {
      const found = registered.find((entry) => entry.id === id);
      if (!found) throw new Error(`No ${id} widget registered`);
      return found;
    };
    const load = (id: string): Promise<unknown> =>
      widget(id).dataProvider({
        caller: {
          actor: { id: "viewer" },
          permission: "admin",
          isAnchor: false,
        },
        signal: new AbortController().signal,
      });

    expect(await load("opportunities-due")).toMatchObject({
      view: {
        blocks: [{ items: [expect.objectContaining({ id: "due-call" })] }],
      },
    });
    expect(await load("opportunities-waiting")).toMatchObject({
      view: {
        blocks: [{ items: [expect.objectContaining({ id: "sent-grant" })] }],
      },
    });
    await harness.reset();
  });
});

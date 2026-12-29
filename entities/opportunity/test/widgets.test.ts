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
      ref: { kind: "user"; userId: string };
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
  async function installed(
    records: readonly ({ id: string } & Record<string, string>)[],
  ): Promise<{
    load: (id: string) => Promise<unknown>;
    reset: () => Promise<void>;
  }> {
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
          ref: { kind: "user", userId: "viewer" },
          permission: "admin",
          isAnchor: false,
        },
        signal: new AbortController().signal,
      });

    return { load, reset: () => harness.reset() };
  }

  it("show due and submitted opportunities to an admin", async () => {
    const { load, reset } = await installed([
      { id: "due-call", status: "in", deadline: inDays(5) },
      {
        id: "sent-grant",
        status: "submitted",
        submittedAt: inDays(-20),
        decisionBy: inDays(40),
      },
    ]);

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
    await reset();
  });

  // Home's Needs you counts what a widget says waits on the person: what the
  // agenda puts under Act now, each record once.
  it("count a missed deadline, one within 14 days and an overdue decision as needing attention", async () => {
    const { load, reset } = await installed([
      { id: "missed-call", status: "drafting", deadline: inDays(-3) },
      { id: "due-call", status: "in", deadline: inDays(5) },
      { id: "edge-call", status: "watch", deadline: inDays(14) },
      { id: "later-call", status: "in", deadline: inDays(15) },
      {
        id: "late-grant",
        status: "submitted",
        submittedAt: inDays(-40),
        decisionBy: inDays(-10),
      },
      {
        id: "sent-grant",
        status: "submitted",
        submittedAt: inDays(-20),
        decisionBy: inDays(40),
      },
    ]);

    expect(await load("opportunities-due")).toMatchObject({
      digest: {
        items: expect.arrayContaining([
          { label: "Deadlines missed", value: "1", tone: "warn" },
          { label: "Due within 14 days", value: "2", tone: "warn" },
        ]),
        attention: 3,
      },
    });
    expect(await load("opportunities-waiting")).toMatchObject({
      digest: {
        items: expect.arrayContaining([
          { label: "Decisions overdue", value: "1", tone: "warn" },
        ]),
        attention: 1,
      },
    });
    await reset();
  });

  it("need nothing when every date is more than 14 days ahead", async () => {
    const { load, reset } = await installed([
      { id: "due-call", status: "in", deadline: inDays(20) },
    ]);
    expect(await load("opportunities-due")).toMatchObject({
      digest: { attention: 0 },
    });
    await reset();
  });
});

import { describe, expect, it } from "bun:test";
import { baseEntitySchema } from "@brains/plugins";
import {
  createPluginHarness,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import {
  FormAdmission,
  FormIntake,
  FormStorageSlots,
  formDefinitionSchema,
} from "../src";
import { noteTarget } from "./fake-target";

const peer = "192.0.2.1";
const signal = new AbortController().signal;
const policy = {
  windowSeconds: 60,
  globalRequests: 100,
  networkRequests: 50,
  globalForms: 10,
  networkForms: 5,
  globalSubmissions: 8,
  networkSubmissions: 4,
  tokenTtlSeconds: 30,
  receiptTtlSeconds: 120,
  maxEntries: 20,
};

describe("a form that sends no alert", () => {
  it("saves each submission with nothing left in flight and nothing queued", async () => {
    const harness = createPluginHarness();
    harness
      .getEntityRegistry()
      .registerEntityType(
        "note-request",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("note-request"),
      );
    const state = harness.getMockShell().getRuntimeState();
    const form = formDefinitionSchema.parse({
      id: "quiet",
      target: "note-request",
      title: "Quiet",
      steps: [{ fields: [{ kind: "text", id: "name", label: "Name" }] }],
      notify: { enabled: false },
    });
    const options = { namespace: "forms.quiet.admission", idPrefix: "quiet" };
    const admission = new FormAdmission(state, policy, options);
    const queued: string[] = [];
    const slots = { namespace: "forms.quiet.storage", idPrefix: "quiet" };
    const intake = new FormIntake({
      form,
      target: noteTarget,
      admission,
      entities: harness.getEntityService(),
      state,
      slots,
      enqueueNotification: async (id): Promise<void> => {
        queued.push(id);
      },
    });
    const issued = await admission.issue(peer);
    if (issued.kind !== "issued") throw new Error("No form");
    const saved = await intake.submit(
      issued.token,
      { name: "Ada" },
      peer,
      signal,
    );
    expect(saved.kind).toBe("saved");
    expect(queued).toEqual([]);
    expect(await new FormStorageSlots(state, slots, Date.now).list()).toEqual(
      [],
    );
    expect(await intake.maintain(signal)).toMatchObject({
      pendingNotifications: 0,
    });
  });
});

describe("a package that follows each stored record", () => {
  async function submit(
    afterStored: (id: string) => Promise<void>,
  ): Promise<Awaited<ReturnType<FormIntake["submit"]>>> {
    const harness = createPluginHarness();
    harness
      .getEntityRegistry()
      .registerEntityType(
        "note-request",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("note-request"),
      );
    const state = harness.getMockShell().getRuntimeState();
    const form = formDefinitionSchema.parse({
      id: "quiet",
      target: "note-request",
      title: "Quiet",
      steps: [{ fields: [{ kind: "text", id: "name", label: "Name" }] }],
      notify: { enabled: false },
    });
    const admission = new FormAdmission(state, policy, {
      namespace: "forms.quiet.admission",
      idPrefix: "quiet",
    });
    const intake = new FormIntake({
      form,
      target: noteTarget,
      admission,
      entities: harness.getEntityService(),
      state,
      slots: { namespace: "forms.quiet.storage", idPrefix: "quiet" },
      enqueueNotification: async (): Promise<void> => {},
      afterStored,
    });
    const issued = await admission.issue(peer);
    if (issued.kind !== "issued") throw new Error("No form");
    return intake.submit(issued.token, { name: "Ada" }, peer, signal);
  }

  it("hands it the record's id once the record is stored", async () => {
    const followed: string[] = [];
    const saved = await submit(async (id) => {
      followed.push(id);
    });
    if (saved.kind !== "saved") throw new Error("Not saved");
    expect(followed).toEqual([saved.id]);
  });

  it("saves the submission even when what follows it fails", async () => {
    const saved = await submit(async () => {
      throw new Error("The queue is down");
    });
    expect(saved.kind).toBe("saved");
  });
});

describe("answers a form accepts and its target does not", () => {
  it("are refused by field with no record kept, and the same page may be sent again", async () => {
    const harness = createPluginHarness();
    harness
      .getEntityRegistry()
      .registerEntityType(
        "note-request",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("note-request"),
      );
    const state = harness.getMockShell().getRuntimeState();
    const admission = new FormAdmission(state, policy, {
      namespace: "forms.picky.admission",
      idPrefix: "picky",
    });
    const entities = harness.getEntityService();
    const intake = new FormIntake({
      form: formDefinitionSchema.parse({
        id: "picky",
        target: "note-request",
        title: "Picky",
        steps: [{ fields: [{ kind: "text", id: "name", label: "Name" }] }],
        notify: { enabled: false },
      }),
      target: {
        ...noteTarget,
        refuseAnswers: ({ name }): Record<string, string> | undefined =>
          name === "Ada" ? undefined : { name: "Only Ada may." },
      },
      admission,
      entities,
      state,
      slots: { namespace: "forms.picky.storage", idPrefix: "picky" },
      enqueueNotification: async (): Promise<void> => {},
    });
    const issued = await admission.issue(peer);
    if (issued.kind !== "issued") throw new Error("No form");
    expect(
      await intake.submit(issued.token, { name: "Bob" }, peer, signal),
    ).toEqual({
      kind: "denied",
      reason: "invalid-submission",
      errors: { name: "Only Ada may." },
    });
    expect(
      await entities.listEntities({
        entityType: "note-request",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    ).toEqual([]);
    expect(
      (await intake.submit(issued.token, { name: "Ada" }, peer, signal)).kind,
    ).toBe("saved");
  });
});

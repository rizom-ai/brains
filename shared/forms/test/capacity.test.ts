import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { FormAdmission, type FormAdmissionPolicy } from "../src";
import { formCapacity } from "../src/capacity";

const policy: FormAdmissionPolicy = {
  windowSeconds: 60,
  globalRequests: 100,
  networkRequests: 50,
  globalForms: 10,
  networkForms: 5,
  globalSubmissions: 4,
  networkSubmissions: 2,
  tokenTtlSeconds: 30,
  receiptTtlSeconds: 120,
  maxEntries: 20,
};
const start = Date.parse("2026-09-21T10:00:00.000Z");

describe("FormAdmission.usage", () => {
  it("reads this window's use without writing, and nothing once it ends", async () => {
    const clock = { now: start };
    const admission = new FormAdmission(
      createMemoryRuntimeStateNamespace(),
      policy,
      { namespace: "contact.admission", idPrefix: "contact" },
      () => clock.now,
    );
    expect(await admission.usage()).toEqual({
      requests: 0,
      forms: 0,
      submissions: 0,
    });

    await admission.checkRequest("192.0.2.1");
    await admission.issue("192.0.2.1");
    const used = await admission.usage();
    expect(used).toEqual({ requests: 1, forms: 1, submissions: 0 });
    // Reading twice changes nothing.
    expect(await admission.usage()).toEqual(used);

    clock.now += 60_000;
    expect(await admission.usage()).toEqual({
      requests: 0,
      forms: 0,
      submissions: 0,
    });
  });
});

describe("formCapacity", () => {
  it("names each admission limit with its use and where it is set", () => {
    const limits = formCapacity({
      formId: "paste",
      pluginId: "paperstage-intake",
      policy,
      usage: { requests: 7, forms: 3, submissions: 1 },
    });
    expect(limits).toContainEqual({
      area: "form paste",
      limit: "submissions per window, all visitors",
      value: 4,
      unit: "submissions",
      used: 1,
      setIn:
        "brain.yaml plugins.paperstage-intake.intake.admission.globalSubmissions",
    });
    expect(limits).toContainEqual({
      area: "form paste",
      limit: "submissions per window, one network",
      value: 2,
      unit: "submissions",
      setIn:
        "brain.yaml plugins.paperstage-intake.intake.admission.networkSubmissions",
    });
    expect(limits).toContainEqual({
      area: "form paste",
      limit: "window",
      value: 60,
      unit: "seconds",
      setIn:
        "brain.yaml plugins.paperstage-intake.intake.admission.windowSeconds",
    });
    expect(limits).toHaveLength(7);
  });
});

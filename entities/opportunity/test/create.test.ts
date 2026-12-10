import { beforeEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import type { CreateInput, CreateInterceptionResult } from "@brains/plugins";
import type { OpportunityConfigInput } from "../src";
import { opportunityPlugin } from "./opportunity-plugin";

// Opportunities arrive through system_create: the title, the fields the
// caller states, and the body. The brain's default applicant fills in when
// none is named, and a record already holding that title is not duplicated.
describe("creating an opportunity", () => {
  let harness: ReturnType<typeof createPluginHarness>;

  async function install(config: OpportunityConfigInput = {}): Promise<void> {
    harness = createPluginHarness({ dataDir: "/tmp/test-opportunity" });
    await harness.installPlugin(opportunityPlugin(config));
  }

  async function create(
    input: Omit<CreateInput, "entityType">,
  ): Promise<CreateInterceptionResult | undefined> {
    return harness.getEntityRegistry().getCreateInterceptor("opportunity")?.(
      { entityType: "opportunity", ...input },
      { interfaceType: "mcp", actor: { kind: "user", userId: "yeehaa" } },
    );
  }

  async function stored(): Promise<
    Array<{ id: string; content: string; metadata: Record<string, unknown> }>
  > {
    return harness.getEntityService().listEntities({
      entityType: "opportunity",
      options: { filter: { visibilityScope: "restricted" } },
    });
  }

  beforeEach(async () => {
    await install({ defaultApplicant: "foundation" });
  });

  it("exposes no tools of its own", () => {
    expect(harness.getCapabilities().tools).toHaveLength(0);
  });

  it("creates a watch record for the brain's applicant", async () => {
    const result = await create({
      title: "NLnet NGI Zero Commons",
      visibility: "restricted",
      content: "Open call for commons infrastructure.",
      fields: { kind: "grant", deadline: "2027-02-01", amount: "€50k" },
    });

    expect(result).toMatchObject({
      kind: "handled",
      result: { success: true, data: { status: "created" } },
    });
    const [record] = await stored();
    expect(record?.id).toBe("nlnet-ngi-zero-commons");
    expect(record?.metadata).toMatchObject({
      title: "NLnet NGI Zero Commons",
      kind: "grant",
      status: "watch",
      applicant: "foundation",
      deadline: "2027-02-01",
      amount: "€50k",
    });
    expect(record?.content).toContain("Open call for commons infrastructure.");
  });

  it("keeps the applicant and status the caller names", async () => {
    await create({
      title: "Sequoia OSS Fellowship",
      content: "Why it fits.",
      visibility: "restricted",
      fields: {
        kind: "fellowship",
        applicant: "personal",
        status: "submitted",
        submittedAt: "2026-08-23",
      },
    });
    expect((await stored())[0]?.metadata).toMatchObject({
      applicant: "personal",
      status: "submitted",
      submittedAt: "2026-08-23",
    });
  });

  it("is restricted, and says so", async () => {
    const result = await create({
      title: "Public call",
      content: "Why it fits.",
      fields: { kind: "call" },
    });
    expect(JSON.stringify(result)).toContain("restricted");
    expect(await stored()).toHaveLength(0);
  });

  it("asks for the kind when none is named", async () => {
    const result = await create({
      title: "Something",
      content: "Why it fits.",
      visibility: "restricted",
    });
    expect(JSON.stringify(result)).toContain("kind");
    expect(await stored()).toHaveLength(0);
  });

  it("refuses a record that breaks its rules, naming the field", async () => {
    const result = await create({
      title: "Old call",
      content: "Why it fits.",
      visibility: "restricted",
      fields: { kind: "call", status: "passed" },
    });
    expect(JSON.stringify(result)).toContain("passedReason");
    expect(await stored()).toHaveLength(0);
  });

  it("does not create a second record with the same title", async () => {
    const input = {
      title: "Mozilla Human-Scale AI",
      content: "Why it fits.",
      visibility: "restricted" as const,
      fields: { kind: "programme" },
    };
    await create(input);
    const again = await create(input);
    expect(JSON.stringify(again)).toContain("mozilla-human-scale-ai");
    expect(await stored()).toHaveLength(1);
  });

  it("defaults the applicant to self", async () => {
    await install();
    await create({
      title: "Residency",
      content: "Why it fits.",
      visibility: "restricted",
      fields: { kind: "programme" },
    });
    expect((await stored())[0]?.metadata["applicant"]).toBe("self");
  });
});

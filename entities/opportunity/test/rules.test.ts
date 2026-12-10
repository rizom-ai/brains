import { describe, expect, it } from "bun:test";
import { opportunity, opportunityMetadataSchema } from "../src";

function document(frontmatter: Record<string, unknown>): string {
  const lines = Object.entries(frontmatter).map(([key, value]) =>
    Array.isArray(value)
      ? `${key}:\n${value.map((item) => `  - ${JSON.stringify(item)}`).join("\n")}`
      : `${key}: ${String(value)}`,
  );
  return `---\n${lines.join("\n")}\n---\n\nWhy it fits.\n`;
}

const base = {
  title: "Basis Fellowship",
  kind: "fellowship",
  status: "watch",
  applicant: "personal",
};

/** What a write that should be refused threw. */
async function rejection(write: Promise<void>): Promise<string> {
  try {
    await write;
  } catch (error) {
    return String(error);
  }
  throw new Error("The write was accepted");
}

async function persist(
  frontmatter: Record<string, unknown>,
  visibility: "public" | "shared" | "restricted" = "restricted",
): Promise<void> {
  await opportunity.validatePersist?.({
    content: document(frontmatter),
    visibility,
  });
}

describe("an opportunity's stored record", () => {
  it("accepts a restricted record with title, kind, status and applicant", async () => {
    await persist(base);
  });

  it("is restricted, always", async () => {
    expect(await rejection(persist(base, "public"))).toMatch(/restricted/);
    expect(await rejection(persist(base, "shared"))).toMatch(/restricted/);
  });

  it("names why it was passed on", async () => {
    expect(await rejection(persist({ ...base, status: "passed" }))).toMatch(
      /passedReason/,
    );
    await persist({ ...base, status: "passed", passedReason: "Missed it" });
  });

  it("states when it was submitted", async () => {
    expect(await rejection(persist({ ...base, status: "submitted" }))).toMatch(
      /submittedAt/,
    );
    await persist({ ...base, status: "submitted", submittedAt: "2026-08-24" });
  });

  it("refuses an unknown kind or status", async () => {
    expect(await rejection(persist({ ...base, kind: "lottery" }))).toMatch(/./);
    expect(await rejection(persist({ ...base, status: "maybe" }))).toMatch(/./);
  });

  it("holds dates as calendar dates", async () => {
    expect(
      await rejection(persist({ ...base, deadline: "mid-January" })),
    ).toMatch(/./);
    await persist({
      ...base,
      deadline: "2027-01-15",
      decisionBy: "2027-02-28",
    });
  });

  it("links applications and sources by entry address", async () => {
    await persist({
      ...base,
      applications: ["note/basis-fellowship-application-draft"],
      sources: ["@board.rizom.ai/note/foundation-funding-pipeline"],
    });
    expect(
      await rejection(persist({ ...base, applications: ["not an address"] })),
    ).toMatch(/./);
  });

  it("reads its metadata as written", () => {
    const parsed = opportunityMetadataSchema.parse({
      ...base,
      amount: "$50k unrestricted",
      deadline: "2027-01-15",
    });
    expect(parsed).toMatchObject({ amount: "$50k unrestricted" });
    expect(parsed.applications).toEqual([]);
    expect(parsed.sources).toEqual([]);
  });
});

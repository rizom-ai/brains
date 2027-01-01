import { describe, expect, it } from "bun:test";
import { opportunityMetadataSchema } from "@brains/opportunity-pipeline";
import { opportunity } from "../src";

const base = {
  title: "Hazel Lantern Fellowship",
  kind: "fellowship",
  status: "watch",
  applicant: "personal",
};

/** The problems the runtime's metadata check finds, joined; empty when none. */
function problems(metadata: Record<string, unknown>): string {
  const parsed = opportunityMetadataSchema.safeParse(metadata);
  return parsed.success
    ? ""
    : parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
}

/** What a write that should be refused threw. */
async function rejection(write: Promise<void>): Promise<string> {
  try {
    await write;
  } catch (error) {
    return String(error);
  }
  throw new Error("The write was accepted");
}

/** The persist check as the runtime calls it: the record's body, no frontmatter. */
async function persist(
  visibility: "public" | "shared" | "restricted",
): Promise<void> {
  await opportunity.validatePersist?.({
    content: "Why it fits.\n",
    visibility,
  });
}

describe("an opportunity's stored record", () => {
  it("accepts a restricted record whose body carries no frontmatter", async () => {
    await persist("restricted");
  });

  it("is restricted, always", async () => {
    expect(await rejection(persist("public"))).toMatch(/restricted/);
    expect(await rejection(persist("shared"))).toMatch(/restricted/);
  });

  it("has no other reader for an editor to offer", () => {
    expect(opportunity.config?.fixedVisibility).toBe("restricted");
  });

  it("accepts title, kind, status and applicant", () => {
    expect(problems(base)).toBe("");
  });

  it("names why it was passed on", () => {
    expect(problems({ ...base, status: "passed" })).toMatch(/passedReason/);
    expect(
      problems({ ...base, status: "passed", passedReason: "Missed it" }),
    ).toBe("");
  });

  it("states when it was submitted", () => {
    expect(problems({ ...base, status: "submitted" })).toMatch(/submittedAt/);
    expect(
      problems({ ...base, status: "submitted", submittedAt: "2026-08-24" }),
    ).toBe("");
  });

  it("refuses an unknown kind or status", () => {
    expect(problems({ ...base, kind: "lottery" })).toMatch(/kind/);
    expect(problems({ ...base, status: "maybe" })).toMatch(/status/);
  });

  it("holds dates as calendar dates, a YAML timestamp as its day", () => {
    expect(problems({ ...base, deadline: "mid-January" })).toMatch(/deadline/);
    const parsed = opportunityMetadataSchema.parse({
      ...base,
      deadline: "2027-01-15T00:00:00.000Z",
      decisionBy: "2027-02-28",
    });
    expect(parsed.deadline).toBe("2027-01-15");
    expect(parsed.decisionBy).toBe("2027-02-28");
  });

  it("links applications and sources by entry address", () => {
    expect(
      problems({
        ...base,
        applications: ["note/hazel-lantern-fellowship-draft"],
        sources: ["@atlas.example.org/note/community-map-calls"],
      }),
    ).toBe("");
    expect(problems({ ...base, applications: ["not an address"] })).toMatch(
      /applications/,
    );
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

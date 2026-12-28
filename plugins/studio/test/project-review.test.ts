import { expect, it } from "bun:test";
import { checkedReview } from "../src/project-review";
const sources = [
  { entityType: "project", id: "p", text: "We have a budget of €500." },
  { entityType: "opportunity", id: "fund", text: "Attach a budget." },
];
const evidence = [{ source: 1, quote: "budget of €500" }];
const requirement = {
  requirement: "Attach a budget.",
  finding: "Budget figure only",
  state: "gap",
  evidence,
  draft: "[Attach budget]",
};
const response = {
  points: [{ text: "We have a budget", evidence }],
  requirements: [requirement],
};
it("returns cited observations and a review draft, never a claim of submission", () => {
  expect(checkedReview("draft", sources, "fund", response, true)).toMatchObject(
    {
      assessment: "gaps",
      requirements: [{ draft: "[Needs review: Budget figure only]" }],
    },
  );
  expect(
    checkedReview("readiness", sources, "fund", response, true).requirements[0],
  ).not.toHaveProperty("draft");
  expect(
    checkedReview("summary", sources, undefined, response, true).requirements,
  ).toEqual([]);
});
it("requires two distinct cited sources for a contradiction and labels outdated decisions", () => {
  const records = [
    ...sources,
    {
      entityType: "decision",
      id: "old",
      text: "Approved €600",
      superseded: true,
    },
  ];
  const issue = {
    text: "Budget changed",
    evidence: [...evidence, { source: 3, quote: "Approved €600" }],
  };
  const read = (issues: unknown[]): ReturnType<typeof checkedReview> =>
    checkedReview("summary", records, undefined, { ...response, issues }, true);
  expect(read([issue])).toMatchObject({
    issues: [{ kind: "superseded", text: "Budget changed" }],
  });
  expect(() =>
    read([{ ...issue, evidence: [...evidence, ...evidence] }]),
  ).toThrow();
  expect(() =>
    read([
      { ...issue, evidence: [...evidence, { source: 3, quote: "unseen" }] },
    ]),
  ).toThrow();
});

it("does not certify an empty, partial, conflicting or unsupported assessment", () => {
  const check = (
    requirements: unknown[],
    complete = true,
  ): ReturnType<typeof checkedReview> =>
    checkedReview(
      "readiness",
      sources,
      "fund",
      { ...response, requirements },
      complete,
    );
  expect(check([]).assessment).toBe("unknown");
  const oldDecision = {
    entityType: "decision",
    id: "old",
    text: "Approved €500",
    superseded: true,
  };
  expect(() =>
    checkedReview(
      "readiness",
      [...sources, oldDecision],
      "fund",
      {
        ...response,
        requirements: [
          {
            ...requirement,
            state: "supported",
            evidence: [{ source: 3, quote: "Approved €500" }],
          },
        ],
      },
      true,
    ),
  ).toThrow();
  const supported = {
    ...requirement,
    state: "supported",
    draft: "Our proposed budget is €500.",
  };
  expect(
    checkedReview(
      "draft",
      sources,
      "fund",
      { ...response, requirements: [supported] },
      true,
    ),
  ).toMatchObject({
    assessment: "supported",
    requirements: [{ draft: supported.draft }],
  });
  expect(
    check([{ ...requirement, state: "supported" }], false).assessment,
  ).toBe("unknown");
  expect(check([{ ...requirement, state: "conflict" }]).assessment).toBe(
    "gaps",
  );
  expect(() =>
    check([{ ...requirement, state: "supported", evidence: [] }]),
  ).toThrow();
  expect(() =>
    check([
      {
        ...requirement,
        state: "supported",
        evidence: [{ source: 2, quote: "Attach a budget." }],
      },
    ]),
  ).toThrow();
  expect(() =>
    check([{ ...requirement, requirement: "Also attach ID" }]),
  ).toThrow();
  expect(() =>
    check([{ ...requirement, evidence: [{ source: 1, quote: "€600" }] }]),
  ).toThrow();
  expect(() =>
    check([{ ...requirement, evidence: [{ source: 3, quote: "budget" }] }]),
  ).toThrow();
});

import { expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { analysis, checkedReview, rewritten } from "../src/project-review";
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
  issues: [],
  points: [{ text: "We have a budget", evidence }],
  requirements: [requirement],
};
it("labels earlier experience as context and never assesses current readiness from it", () => {
  expect(
    checkedReview("precedent", sources, undefined, response, true),
  ).toMatchObject({
    assessment: "not assessed",
    requirements: [],
    points: response.points,
  });
});
it("keeps readiness states and never counts the comparison target as its own proof", () => {
  const target = {
    entityType: "event",
    id: "launch",
    text: "Attach a budget.",
  };
  const review = checkedReview(
    "reassess",
    [...sources, target],
    "launch",
    {
      ...response,
      requirements: [
        {
          ...requirement,
          state: "supported",
          evidence: [{ source: 3, quote: "Attach a budget." }],
        },
      ],
    },
    true,
    "event",
  );
  expect(review.sections[0]?.state).toBe("gap");
  expect(review.requirements[0]?.draft).toBeUndefined();
});
it("does not let application notes or precedent prove their own claims", () => {
  for (const provenance of ["application", "precedent", "reported"] as const) {
    const records = [
      { entityType: "note", id: "mine", text: "budget of €500", provenance },
      ...sources.slice(1),
    ];
    expect(
      checkedReview(
        "readiness",
        records,
        "fund",
        { ...response, requirements: [{ ...requirement, state: "supported" }] },
        true,
      ).requirements[0]?.state,
    ).toBe("gap");
  }
});
it("asks for every field, since a model's provider refuses a schema with optional ones", () => {
  const optional: string[] = [];
  function walk(node: unknown, path: string): void {
    if (!node || typeof node !== "object") return;
    if ("properties" in node && node.properties) {
      const required =
        "required" in node && Array.isArray(node.required) ? node.required : [];
      for (const key of Object.keys(node.properties))
        if (!required.includes(key)) optional.push(`${path}.${key}`);
    }
    for (const [key, value] of Object.entries(node))
      walk(value, `${path}.${key}`);
  }
  walk(z.toJSONSchema(analysis, { io: "input" }), "analysis");
  expect(optional).toEqual([]);
});
it("returns cited observations and a review draft, never a claim of submission", () => {
  expect(checkedReview("draft", sources, "fund", response, true)).toMatchObject(
    {
      assessment: "gaps",
      requirements: [
        { draft: "[Attach budget]\n\n[Needs review: Budget figure only]" },
      ],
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
  for (const cited of [
    [...evidence, ...evidence],
    [...evidence, { source: 3, quote: "unseen" }],
  ])
    expect(read([{ ...issue, evidence: cited }, issue])).toMatchObject({
      issues: [{ kind: "superseded" }],
      leftOut: 1,
    });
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
  expect(
    checkedReview(
      "draft",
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
  ).toMatchObject({
    assessment: "gaps",
    requirements: [
      { state: "gap", draft: "[Needs review: Budget figure only]" },
    ],
  });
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
  // Nothing in the project proves it: the call itself, no quote, or a wrong one.
  for (const cited of [
    [],
    [{ source: 2, quote: "Attach a budget." }],
    [{ source: 1, quote: "€600" }],
  ])
    expect(
      check([{ ...requirement, state: "supported", evidence: cited }]),
    ).toMatchObject({ assessment: "gaps", requirements: [{ state: "gap" }] });
  // A requirement the call does not make is left out, and nothing is certain.
  expect(
    check([
      { ...requirement, state: "supported" },
      { ...requirement, requirement: "Also attach ID" },
    ]),
  ).toMatchObject({
    assessment: "unknown",
    leftOut: 1,
    requirements: [{ requirement: "Attach a budget." }],
  });
});

it("keeps what it can prove, and says nothing when it can prove nothing", () => {
  const point = (quote: string): object => ({
    text: quote,
    evidence: [{ source: 1, quote }],
  });
  const read = (points: object[]): ReturnType<typeof checkedReview> =>
    checkedReview("summary", sources, undefined, { ...response, points }, true);
  expect(read([point("a budget of €500"), point("€600")])).toMatchObject({
    points: [{ text: "a budget of €500" }],
    leftOut: 1,
  });
  expect(() => read([point("€600")])).toThrow();
});

it("rewords a draft and nothing else about it", () => {
  const earlier = [
    {
      requirement: "Attach a budget.",
      state: "gap" as const,
      draft: "We have €500 to spend.",
      note: "No total",
    },
    {
      requirement: "Attach ID.",
      state: "gap" as const,
      draft: "",
      note: "No ID",
    },
  ];
  const row = (requirement: string, draft: string): object => ({
    requirement,
    finding: "All good",
    state: "supported",
    evidence: [],
    draft,
  });
  const reword = (requirements: object[]): ReturnType<typeof rewritten> =>
    rewritten(earlier, { ...response, requirements });
  expect(
    reword([
      row("Attach ID.", "We are a foundation."),
      row("attach a budget", "€500."),
      row("Something new", "Yes."),
    ]),
  ).toEqual(
    earlier.map((section, i) => (i ? section : { ...section, draft: "€500." })),
  );
  expect(() => reword([])).toThrow();
  expect(() => reword([row("Attach ID.", "We are a foundation.")])).toThrow();
});

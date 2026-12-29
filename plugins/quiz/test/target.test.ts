import { describe, expect, it } from "bun:test";
import { formDefinitionSchema, localizeForm } from "@brains/forms";
import { quizResultAdapter, quizResultTarget, type QuizResult } from "../src";

const options = [
  {
    value: "a",
    label: "Seeking",
    scores: [{ dimension: "identity", outcome: "seeking" }],
  },
  {
    value: "b",
    label: "Play",
    scores: [{ dimension: "identity", outcome: "play" }],
  },
];
const quiz = formDefinitionSchema.parse({
  id: "brand-test",
  target: "quiz-result",
  title: "Brand test",
  steps: [
    {
      fields: [
        { kind: "choice", id: "q1", label: "Who are you?", options },
        { kind: "choices", id: "q2", label: "And also?", options },
        { kind: "longText", id: "story", label: "Your story" },
      ],
    },
    {
      fields: [
        { kind: "text", id: "name", label: "Name" },
        { kind: "email", id: "email", label: "Email" },
      ],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "identity",
        title: "Identity",
        outcomes: [
          { id: "seeking", title: "Seeking" },
          { id: "play", title: "Play" },
        ],
      },
    ],
  },
});
/** The quiz's version in zh-TW: its first question and outcome translated. */
const zhTW = {
  steps: [
    {
      id: "step-1",
      fields: [
        {
          id: "q1",
          label: "你是誰？",
          options: [{ value: "a", label: "探索" }],
        },
      ],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "identity",
        title: "認同",
        outcomes: [{ id: "seeking", title: "探索" }],
      },
    ],
  },
};
const receivedAt = Date.parse("2026-11-07T10:00:00.000Z");
function entity(record: {
  content: string;
  metadata: Record<string, unknown>;
}): QuizResult {
  return quizResultTarget.schema.parse({
    id: "brand-test-1",
    entityType: "quiz-result",
    visibility: "restricted",
    content: record.content,
    contentHash: "x",
    created: "2026-11-07T10:00:00.000Z",
    updated: "2026-11-07T10:00:00.000Z",
    metadata: record.metadata,
  });
}

describe("a quiz result", () => {
  it("keeps each answer as the taker saw it and each result as shown", () => {
    const record = quizResultTarget.record({
      form: localizeForm(quiz, "zh-TW", zhTW),
      answers: {
        q1: "a",
        q2: ["a", "b"],
        story: "",
        name: "Ada",
        email: "ada@example.com",
      },
      receivedAt,
      notify: true,
      results: [{ dimension: "identity", outcome: "seeking" }],
      scores: [{ dimension: "identity", outcome: "seeking", points: 2 }],
      readings: [],
      language: "zh-TW",
    });
    const { frontmatter } = quizResultAdapter.parseContent(record.content);
    expect(frontmatter).toEqual({
      quiz: "brand-test",
      quizTitle: "Brand test",
      language: "zh-TW",
      receivedAt: "2026-11-07T10:00:00.000Z",
      status: "new",
      notification: "pending",
      name: "Ada",
      email: "ada@example.com",
      results: [
        {
          dimension: "identity",
          title: "認同",
          outcome: "seeking",
          outcomeTitle: "探索",
        },
      ],
      // What each outcome scored, under the titles the taker saw.
      scores: [{ title: "認同", outcomes: [{ title: "探索", points: 2 }] }],
      answers: [
        { field: "q1", label: "你是誰？", value: "探索" },
        // Its options are not translated: the taker saw them as written.
        { field: "q2", label: "And also?", value: ["Seeking", "Play"] },
      ],
    });
    expect(record.metadata).toEqual({
      title: "Brand test",
      quiz: "brand-test",
      receivedAt: "2026-11-07T10:00:00.000Z",
      status: "new",
      notification: "pending",
      contact: true,
    });
    // A later edit to the quiz never changes what an older result says.
    const edited = formDefinitionSchema.parse({
      ...quiz,
      steps: [
        {
          fields: [
            {
              kind: "choice",
              id: "q9",
              label: "Renamed",
              options: [options[1]],
            },
          ],
        },
      ],
      translations: undefined,
    });
    expect(quizResultTarget.alert(entity(record), edited)).toEqual({
      answers: [
        { label: "你是誰？", value: "探索" },
        { label: "And also?", value: "Seeking, Play" },
      ],
      outcomes: [{ label: "認同", value: "探索" }],
      replyTo: "ada@example.com",
    });
  });

  it("keeps a result's second outcome and each reading, in the words the taker saw", () => {
    const method = formDefinitionSchema.parse({
      ...quiz,
      scoring: {
        dimensions: [
          {
            id: "identity",
            title: "Identity",
            secondaryRatio: 0.5,
            outcomes: [
              { id: "seeking", title: "Seeking" },
              { id: "play", title: "Play" },
            ],
          },
        ],
        tables: [
          {
            id: "loop",
            title: "Loop",
            cells: {
              seeking: { seeking: 0, play: 1 },
              play: { seeking: 1, play: 0 },
            },
          },
        ],
        readings: [
          {
            kind: "lookup",
            id: "pairing",
            title: "Pairing",
            rows: "identity",
            columns: "identity",
            table: "loop",
            bands: [
              { id: "good", title: "Good", min: 1 },
              { id: "best", title: "Best", min: 0 },
            ],
            lines: { seeking: { seeking: "Explore together." } },
          },
          {
            kind: "profile",
            id: "capabilities",
            title: "Capabilities",
            of: ["identity"],
            axes: [{ id: "attention", title: "Attention" }],
            values: {
              seeking: { attention: 4 },
              play: { attention: 1 },
            },
          },
        ],
      },
    });
    const record = quizResultTarget.record({
      form: localizeForm(method, "zh-TW", {
        scoring: {
          dimensions: [
            {
              id: "identity",
              title: "認同",
              outcomes: [
                { id: "seeking", title: "探索" },
                { id: "play", title: "玩樂" },
              ],
            },
          ],
          readings: [
            {
              id: "pairing",
              title: "配對",
              bands: [{ id: "best", title: "最合拍" }],
              lines: { seeking: { seeking: "一起探索。" } },
            },
            {
              id: "capabilities",
              axes: [{ id: "attention", title: "注意力" }],
            },
          ],
        },
      }),
      answers: { q1: "a", q2: ["a", "b"], story: "", name: "", email: "" },
      receivedAt,
      notify: false,
      results: [
        { dimension: "identity", outcome: "seeking", secondary: "play" },
      ],
      scores: [
        { dimension: "identity", outcome: "seeking", points: 2 },
        { dimension: "identity", outcome: "play", points: 1.5 },
      ],
      readings: [
        {
          kind: "lookup",
          reading: "pairing",
          row: "seeking",
          column: "seeking",
          value: 0,
          band: "best",
          line: "一起探索。",
        },
        {
          kind: "profile",
          reading: "capabilities",
          dimension: "identity",
          axes: { attention: 2.71 },
        },
      ],
      language: "zh-TW",
    });
    const { frontmatter } = quizResultAdapter.parseContent(record.content);
    expect(frontmatter.results).toEqual([
      {
        dimension: "identity",
        title: "認同",
        outcome: "seeking",
        outcomeTitle: "探索",
        secondary: "play",
        secondaryTitle: "玩樂",
      },
    ]);
    expect(frontmatter.scores).toEqual([
      {
        title: "認同",
        outcomes: [
          { title: "探索", points: 2 },
          { title: "玩樂", points: 1.5 },
        ],
      },
    ]);
    expect(frontmatter.readings).toEqual([
      {
        reading: "pairing",
        title: "配對",
        value: 0,
        band: "best",
        bandTitle: "最合拍",
        line: "一起探索。",
      },
      {
        reading: "capabilities",
        title: "Capabilities",
        of: "認同",
        axes: [{ title: "注意力", value: 2.71 }],
      },
    ]);
    // The owner reads them in the Inbox under the result.
    expect(quizResultTarget.inbox.detail(entity(record))).toContain(
      "認同: 探索 (and 玩樂)\n配對: 最合拍, 0. 一起探索。\nCapabilities, 認同: 注意力 2.71",
    );
  });

  it("holds no contact details the taker left out, and says when it sends no alert", () => {
    const record = quizResultTarget.record({
      form: quiz,
      answers: { q1: "b", q2: [], story: "x", name: "", email: "" },
      receivedAt,
      notify: false,
      results: [{ dimension: "identity", outcome: "play" }],
      scores: [],
      readings: [],
    });
    const { frontmatter } = quizResultAdapter.parseContent(record.content);
    expect(frontmatter).not.toHaveProperty("email");
    expect(frontmatter).not.toHaveProperty("name");
    expect(frontmatter).not.toHaveProperty("language");
    expect(frontmatter.notification).toBe("none");
    expect(frontmatter.answers).toContainEqual({
      field: "story",
      label: "Your story",
      value: "x",
    });
    expect(record.metadata["contact"]).toBe(false);
    expect(
      quizResultTarget.alert(entity(record), quiz).replyTo,
    ).toBeUndefined();
    expect(
      quizResultTarget.matches(entity(record), {
        form: quiz,
        answers: { q1: "b", q2: [], story: "x", name: "", email: "" },
        receivedAt,
        notify: false,
        results: [],
        scores: [],
        readings: [],
      }),
    ).toBe(true);
    expect(
      quizResultTarget.matches(entity(record), {
        form: quiz,
        answers: { q1: "a", q2: [], story: "x", name: "", email: "" },
        receivedAt,
        notify: false,
        results: [],
        scores: [],
        readings: [],
      }),
    ).toBe(false);
  });

  it("refuses a form whose name or email is not asked as one", () => {
    expect(quizResultTarget.refuse(quiz)).toBeUndefined();
    expect(
      quizResultTarget.refuse(
        formDefinitionSchema.parse({
          ...quiz,
          translations: undefined,
          steps: [{ fields: [{ kind: "text", id: "email", label: "Email" }] }],
          scoring: undefined,
        }),
      ),
    ).toBe('Form "brand-test": a quiz result takes "email" as an email field');
  });
});

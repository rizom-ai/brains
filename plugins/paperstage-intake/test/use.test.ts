import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { USE_EVENTS_PATH } from "@brains/paperstage-format";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { OUTLINES_NAMESPACE } from "../src/outline";
import {
  PaperstageUse,
  USE_LIMITS,
  loadUse,
  type UseSources,
} from "../src/use";
import { PaidWaitlist, WAITLIST_PATH } from "../src/waitlist";

const ORIGIN = "https://paperstage.test";
const NOON = Date.parse("2026-12-10T12:00:00Z");
const DAY = 86_400_000;
const PEER = "203.0.113.9";
const KEY = "a".repeat(64);
const PASTED = `paperstage-paste-${KEY}`;

type State = ReturnType<typeof createMemoryRuntimeStateNamespace>;

interface Setup {
  state: State;
  use: PaperstageUse;
  clock: { now: number };
}

/** Talks the brain has: one pasted, one in the gallery by its slug. */
const talkAt = async (path: string): Promise<string | undefined> =>
  ({
    [`/paperstage/${KEY}`]: PASTED,
    "/paperstages/a-talk": "a-talk",
  })[path];

function setup(state: State = createMemoryRuntimeStateNamespace()): Setup {
  const clock = { now: NOON };
  return {
    state,
    use: new PaperstageUse({ state, talkAt }, () => clock.now),
    clock,
  };
}

const event = (
  body: unknown,
  { origin = ORIGIN }: { origin?: string } = {},
): Request =>
  new Request(`${ORIGIN}${USE_EVENTS_PATH}`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const sources = (
  state: State,
  more: Partial<Omit<UseSources, "state">> = {},
): UseSources => ({
  state,
  pastes: async () => [],
  claims: async () => [],
  pieces: async () => [],
  titleOf: async (id) =>
    ({ [PASTED]: "A pasted talk", "a-talk": "A gallery talk" })[id],
  ...more,
});

const at = (days: number): string => new Date(NOON - days * DAY).toISOString();

type Measures = Awaited<ReturnType<typeof loadUse>>["measures"];
const row = (measures: Measures, id: string): Measures[number] => {
  const found = measures.find((measure) => measure.id === id);
  if (!found) throw new Error(`No measure ${id}`);
  return found;
};
const counts = (measures: Measures, id: string): [number, number, number] => {
  const { total, week, month } = row(measures, id);
  return [total, week, month];
};

describe("counting what the browser does", () => {
  it("counts a save from the fixed list, by UTC day, and answers with nothing", async () => {
    const s = setup();
    const response = await s.use.record(event({ kind: "download" }), {
      remoteAddress: PEER,
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    await s.use.record(event({ kind: "pdf-print" }), { remoteAddress: PEER });
    await s.use.record(event({ kind: "pdf-phone" }), { remoteAddress: PEER });
    s.clock.now = NOON + DAY;
    await s.use.record(event({ kind: "download" }), { remoteAddress: PEER });
    const { measures } = await loadUse(sources(s.state), NOON + DAY);
    expect(counts(measures, "download")).toEqual([2, 2, 2]);
    expect(counts(measures, "pdf-print")).toEqual([1, 1, 1]);
    expect(counts(measures, "pdf-phone")).toEqual([1, 1, 1]);
    expect(row(measures, "download").from).toBe("now");
  });

  it("refuses a kind off the list, and any other site's page", async () => {
    const s = setup();
    expect(
      (await s.use.record(event({ kind: "secret" }), { remoteAddress: PEER }))
        .status,
    ).toBe(400);
    expect(
      (await s.use.record(event("not json"), { remoteAddress: PEER })).status,
    ).toBe(400);
    expect(
      (
        await s.use.record(
          event({ kind: "download" }, { origin: "https://elsewhere.test" }),
          { remoteAddress: PEER },
        )
      ).status,
    ).toBe(403);
    const { measures } = await loadUse(sources(s.state), NOON);
    expect(counts(measures, "download")).toEqual([0, 0, 0]);
  });

  it("refuses a server-side kind from the browser", async () => {
    const s = setup();
    expect(
      (await s.use.record(event({ kind: "made" }), { remoteAddress: PEER }))
        .status,
    ).toBe(400);
    expect(
      (
        await s.use.record(event({ kind: "signin-link" }), {
          remoteAddress: PEER,
        })
      ).status,
    ).toBe(400);
  });

  it("limits each network's hour", async () => {
    const s = setup();
    const sent = await Array.from({
      length: USE_LIMITS.perAskerPerHour,
    }).reduce<Promise<number[]>>(
      async (statuses) => [
        ...(await statuses),
        (await s.use.record(event({ kind: "video" }), { remoteAddress: PEER }))
          .status,
      ],
      Promise.resolve([]),
    );
    expect(sent.every((status) => status === 204)).toBe(true);
    expect(
      (await s.use.record(event({ kind: "video" }), { remoteAddress: PEER }))
        .status,
    ).toBe(429);
    // Another network has its own hour.
    expect(
      (
        await s.use.record(event({ kind: "video" }), {
          remoteAddress: "198.51.100.4",
        })
      ).status,
    ).toBe(204);
  });

  it("counts actions by UTC day and rejects identifying fields", async () => {
    const s = setup();
    for (const extra of [
      { path: "/write" },
      { outline: "private" },
      { visitor: "abc" },
    ]) {
      expect(
        (
          await s.use.record(event({ kind: "first-change", ...extra }), {
            remoteAddress: PEER,
          })
        ).status,
      ).toBe(400);
    }
    await s.use.record(event({ kind: "editor-open" }), { remoteAddress: PEER });
    await s.use.record(event({ kind: "first-change" }), {
      remoteAddress: PEER,
    });
    s.clock.now = Date.parse("2026-12-11T00:00:00Z");
    await s.use.record(event({ kind: "editor-open" }), { remoteAddress: PEER });
    await s.use.made(PASTED);
    await s.use.made(PASTED);
    const { measures, milestonesSince } = await loadUse(
      sources(s.state),
      s.clock.now,
    );
    expect(milestonesSince).toBe("2026-12-10");
    expect(row(measures, "editor-open")).toMatchObject({
      today: 1,
      week: 2,
      from: "milestones",
    });
    expect(row(measures, "first-change")).toMatchObject({ today: 0, total: 1 });
    expect(row(measures, "made")).toMatchObject({ today: 1, total: 1 });
  });

  it("counts public talks by title but only aggregates shared links sent by older pages", async () => {
    const s = setup();
    const play = (path: string): Promise<Response> =>
      s.use.record(event({ kind: "played", path }), { remoteAddress: PEER });
    await play(`/paperstage/${KEY}`);
    await play(`/paperstage/${KEY}`);
    await play("/paperstages/a-talk");
    await play("/paperstages/no-such-talk");
    const { played, measures } = await loadUse(sources(s.state), NOON);
    expect(played).toEqual([
      { id: "a-talk", title: "A gallery talk", plays: 1 },
    ]);
    expect(counts(measures, "played")).toEqual([1, 1, 1]);
    expect(counts(measures, "shared-open")).toEqual([2, 2, 2]);
  });

  it("lists the ten most played, leaving out talks that are gone", async () => {
    const s = setup();
    const ids = Array.from({ length: 12 }, (_, i) => `talk-${i}`);
    const many = new PaperstageUse(
      {
        state: s.state,
        talkAt: async (path): Promise<string> => path.slice(1),
      },
      () => NOON,
    );
    for (const [i, id] of ids.entries())
      for (const _ of Array.from({ length: i + 1 }))
        await many.record(event({ kind: "played", path: `/${id}` }), {
          remoteAddress: `198.51.${i}.1`,
        });
    const { played } = await loadUse(
      sources(s.state, {
        titleOf: async (id) => (id === "talk-11" ? undefined : `Talk ${id}`),
      }),
      NOON,
    );
    expect(played.map(({ id }) => id)).toEqual([
      "talk-10",
      "talk-9",
      "talk-8",
      "talk-7",
      "talk-6",
      "talk-5",
      "talk-4",
      "talk-3",
      "talk-2",
      "talk-1",
    ]);
  });
});

describe("counting what the brain does", () => {
  it("counts edits and sign-ins by link and by code from now", async () => {
    const s = setup();
    await s.use.count("edited");
    await s.use.count("signin-link");
    await s.use.count("signin-link");
    await s.use.count("signin-code");
    const { measures, since } = await loadUse(sources(s.state), NOON);
    expect(counts(measures, "edited")).toEqual([1, 1, 1]);
    expect(counts(measures, "signin-link")).toEqual([2, 2, 2]);
    expect(counts(measures, "signin-code")).toEqual([1, 1, 1]);
    expect(since).toBe(new Date(NOON).toISOString());
  });

  it("says when counting started, once", async () => {
    const s = setup();
    expect((await loadUse(sources(s.state), NOON)).since).toBeNull();
    await s.use.start();
    s.clock.now = NOON + DAY;
    await s.use.start();
    await s.use.count("edited");
    expect((await loadUse(sources(s.state), NOON + DAY)).since).toBe(
      new Date(NOON).toISOString(),
    );
  });

  it("counts every talk made from the start: kept ones from their record, the rest as they are made", async () => {
    const s = setup();
    // Made before counting: still kept.
    const kept = [
      { id: "paperstage-paste-old", created: at(40) },
      { id: "paperstage-paste-week", created: at(3) },
    ];
    // Made since: one still kept, one already gone, one made twice over.
    await s.use.made("paperstage-paste-week");
    await s.use.made("paperstage-paste-new");
    await s.use.made("paperstage-paste-gone");
    await s.use.made("paperstage-paste-new");
    const { measures } = await loadUse(
      sources(s.state, {
        pastes: async () => [
          ...kept,
          { id: "paperstage-paste-new", created: at(0) },
        ],
      }),
      NOON,
    );
    expect(counts(measures, "made")).toEqual([4, 3, 3]);
    expect(row(measures, "made").from).toBe("start");
  });

  it("counts claims, the gallery, drawings, written outlines and the waitlist from the start", async () => {
    const s = setup();
    await s.state
      .scoped({
        namespace: OUTLINES_NAMESPACE,
        schema: z.object({
          jobId: z.string(),
          stage: z.string(),
          at: z.number(),
        }),
      })
      .set("outline-1", { jobId: "j1", stage: "paper", at: NOON - 2 * DAY });
    const waitlist = new PaidWaitlist(
      {
        state: s.state,
        logger: createSilentLogger(),
        changeList: async (): Promise<"unavailable"> => "unavailable",
      },
      () => NOON - 20 * DAY,
    );
    await waitlist.join(
      new Request(`${ORIGIN}${WAITLIST_PATH}`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json" },
        body: JSON.stringify({ email: "one@example.com" }),
      }),
      { remoteAddress: PEER },
    );
    const shown = await loadUse(
      sources(s.state, {
        pastes: async () => [
          { id: "p1", created: at(50), publishedAt: at(45) },
          { id: "p2", created: at(5), publishedAt: at(1) },
          { id: "p3", created: at(5) },
        ],
        claims: async () => [
          { paperstageId: "p1", receivedAt: at(49) },
          // A second claim of the same talk counts once, at the first.
          { paperstageId: "p1", receivedAt: at(2) },
          { paperstageId: "p2", receivedAt: at(4) },
        ],
        pieces: async () => [
          { kind: "piece", created: at(1) },
          { kind: "piece", created: at(60) },
          { kind: "strip", created: at(10) },
        ],
      }),
      NOON,
    );
    const { measures } = shown;
    expect(counts(measures, "claimed")).toEqual([2, 1, 1]);
    expect(counts(measures, "listed")).toEqual([2, 1, 1]);
    expect(counts(measures, "pieces")).toEqual([2, 1, 1]);
    expect(counts(measures, "strips")).toEqual([1, 0, 1]);
    expect(counts(measures, "written")).toEqual([1, 1, 1]);
    expect(counts(measures, "waitlist")).toEqual([1, 0, 1]);
    for (const id of ["claimed", "listed", "pieces", "written", "waitlist"])
      expect(row(measures, id).from).toBe("start");
    // Counts only: no address leaves the brain.
    expect(JSON.stringify(shown)).not.toContain("@example.com");
  });
});

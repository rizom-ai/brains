import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { USE_EVENTS_PATH, type DrawnFamily } from "@brains/paperstage-format";
import type { WebRouteTransportContext } from "@brains/sdk/internal/interface-runtime";
import { createMockLogger } from "@brains/test-utils";
import { DEFAULT_TRUSTED_PROXY, visitorAddress } from "@brains/utils/network";
import { z } from "@brains/utils/zod";
import { ACCESS_PATH, DRAW_CODE_PATH, DrawAccess } from "../src/access";
import { PieceDrawing } from "../src/draw";
import { PaperstageEditing, SAVE_PATH } from "../src/edit";
import { OutlineWriting } from "../src/outline";
import { PAID_CALL_COST_MICRO_USD, type PaidCall } from "../src/paid-calls";
import { PieceRedrawing } from "../src/redraw";
import { OutlineTidying } from "../src/tidy";
import { PaperstageUse } from "../src/use";
import { HOUR } from "../src/visitors";
import { PaidWaitlist, WAITLIST_PATH } from "../src/waitlist";
import { fakeBudget } from "./paid";

const ORIGIN = "https://paperstage.test";

/** What the host makes of a request from the proxy on the container network, in a brain that sets no `http.proxy`. */
function through(headers: Record<string, string>): WebRouteTransportContext {
  const remoteAddress = "172.18.0.2";
  const visitor = visitorAddress(
    remoteAddress,
    new Headers(headers),
    DEFAULT_TRUSTED_PROXY,
  );
  return { remoteAddress, ...(visitor ? { visitorAddress: visitor } : {}) };
}

/** The generated deployment: Cloudflare names the visitor. */
const cloudflare = (address: string): WebRouteTransportContext =>
  through({
    "cf-connecting-ip": address,
    "x-forwarded-for": "172.68.10.20",
  });

/** Another proxy, which the brain was not told about. */
const unnamed = (address: string): WebRouteTransportContext =>
  through({ "x-forwarded-for": address });

const post = (path: string, body: unknown): Request =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

type Visitor = WebRouteTransportContext;
/** One ask, the `index`th of its test. */
type Ask = (visitor: Visitor, index: number) => Promise<Response>;

interface Paperstage {
  paid: ReturnType<typeof fakeBudget>;
  clock: { now: number };
  asks: Record<
    | "writing"
    | "tidying"
    | "drawing"
    | "redrawing"
    | "links"
    | "codes"
    | "saves"
    | "events"
    | "waitlist",
    Ask
  >;
}

function paperstage(budgetUsd = 1_000): Paperstage {
  const clock = { now: 1_000_000 };
  const now = (): number => clock.now;
  const state = createMemoryRuntimeStateNamespace();
  const paid = fakeBudget(budgetUsd);
  const jobs = {
    queue: async (): Promise<string> => "job",
    job: async (): Promise<null> => null,
    jobPlace: async (): Promise<null> => null,
    jobStatus: async (): Promise<string> => "pending",
    keyed: async (): Promise<undefined> => undefined,
    state,
    paid,
  };
  const writing = new OutlineWriting(jobs, now);
  const tidying = new OutlineTidying(jobs, now);
  const drawing = new PieceDrawing(
    {
      ...jobs,
      storedPiece: async (): Promise<null> => null,
      readAsset: async (): Promise<Uint8Array> => new Uint8Array(),
    },
    now,
  );
  const redrawing = new PieceRedrawing(
    {
      ...jobs,
      piece: async (): Promise<null> => null,
      shelf: async (): Promise<Record<string, DrawnFamily>> =>
        Object.fromEntries(
          Array.from({ length: 100 }, (_, piece) => [
            `piece-${piece}`,
            "cut-paper",
          ]),
        ),
    },
    now,
  );
  const unused = async (): Promise<never> => {
    throw new Error("not used here");
  };
  const nobody = async (): Promise<undefined> => undefined;
  const changeList = async (): Promise<"unavailable"> => "unavailable";
  const access = new DrawAccess(
    {
      state,
      origins: [ORIGIN],
      sendLink: async (): Promise<"sent"> => "sent",
      changeList,
      insecurePage: (asked): Response => new Response(asked, { status: 403 }),
      linkPage: (): Response => new Response("The link works"),
    },
    now,
  );
  const editing = new PaperstageEditing(
    {
      state,
      read: async (): Promise<null> => null,
      write: unused,
      reviewAgain: unused,
      askEdited: unused,
      ownedBy: unused,
      ownersOf: unused,
      keep: unused,
    },
    { personOf: nobody, emailOf: nobody },
    now,
  );
  const use = new PaperstageUse({ state, talkAt: nobody }, now);
  const waitlist = new PaidWaitlist(
    { state, logger: createMockLogger(), changeList },
    now,
  );
  return {
    paid,
    clock,
    asks: {
      writing: (visitor) =>
        writing.start(
          post("/paperstage/write", {
            prompt: "A talk on why cities should plant more trees",
            stage: "paper",
          }),
          visitor,
        ),
      tidying: (visitor) =>
        tidying.start(
          post("/paperstage/tidy", {
            outline: "# Quarterly review\n\n## Revenue grew\n\n- North\n",
            stage: "paper",
          }),
          visitor,
        ),
      drawing: (visitor) =>
        drawing.start(
          post("/paperstage/draw", {
            prompt: "a lighthouse in a storm",
            stage: "riso",
          }),
          visitor,
        ),
      redrawing: (visitor, index) =>
        redrawing.start(
          post("/paperstage/redraw", {
            ids: [`piece-${index}`],
            family: "print",
          }),
          visitor,
        ),
      links: (visitor, index) =>
        access.requestLink(
          post(ACCESS_PATH, { email: `r${index}@example.com`, news: false }),
          visitor,
        ),
      codes: (visitor) =>
        access.useCode(
          post(DRAW_CODE_PATH, { code: "000000" }),
          visitor,
          "draw",
        ),
      saves: (visitor) =>
        editing.save(
          post(SAVE_PATH, {
            key: "a".repeat(64),
            version: "1",
            markdown: "# A talk",
          }),
          visitor,
        ),
      events: (visitor) =>
        use.record(post(USE_EVENTS_PATH, { kind: "download" }), visitor),
      waitlist: async (visitor, index): Promise<Response> => {
        const answer = await waitlist.join(
          post(WAITLIST_PATH, { email: `w${index}@example.com` }),
          visitor,
        );
        await waitlist.settled();
        return answer;
      },
    },
  };
}

const answerSchema = z.object({
  error: z.string().optional(),
  stopped: z.string().optional(),
});

/** Why an ask was turned away; undefined when it went ahead. */
async function refusal(response: Response): Promise<string | undefined> {
  if (response.status === 204) return undefined;
  const { error, stopped } = answerSchema.parse(await response.json());
  const why = error ?? stopped;
  // A code or a paperstage that is not there was still let through to look.
  return why === "wrong-code" || why === "not-found" ? undefined : why;
}

/** `count` asks in a row, from `first` on: how many went ahead, and why the last did not. */
async function askAll(
  ask: Ask,
  count: number,
  visitor: (index: number) => Visitor,
  first = 0,
): Promise<{ admitted: number; last: string | undefined }> {
  return Array.from({ length: count }, (_, index) => first + index).reduce(
    async (done, index) => {
      const { admitted } = await done;
      const last = await refusal(await ask(visitor(index), index));
      return { admitted: admitted + (last === undefined ? 1 : 0), last };
    },
    Promise.resolve<{ admitted: number; last: string | undefined }>({
      admitted: 0,
      last: undefined,
    }),
  );
}

const PAID: readonly {
  what: "writing" | "tidying" | "drawing" | "redrawing";
  call: PaidCall;
}[] = [
  { what: "writing", call: "outline" },
  { what: "tidying", call: "tidy" },
  { what: "drawing", call: "piece" },
  { what: "redrawing", call: "redraw" },
];
const OTHERS = [
  { what: "links", network: 5, together: 60 },
  { what: "codes", network: 20, together: 300 },
  { what: "saves", network: 120, together: 600 },
  { what: "events", network: 120, together: 600 },
  { what: "waitlist", network: 5, together: 600 },
] as const;
const ALL = [
  ...PAID.map(({ what }) => ({ what, network: 6, together: 30 })),
  ...OTHERS,
];

describe("one visitor of Paperstage", () => {
  it("keeps first links available when a shared proxy uses the repeat allowance", async () => {
    const ask = paperstage().asks.links;
    const busy = (): Visitor => unnamed("203.0.113.5");
    expect(await askAll(ask, 61, busy)).toEqual({
      admitted: 60,
      last: "rate-limited",
    });
    const other = cloudflare("198.51.100.9");
    expect(await refusal(await ask(other, 61))).toBeUndefined();
    expect(await refusal(await ask(other, 62))).toBe("rate-limited");
  });

  it.each(ALL)(
    "behind Cloudflare has $network $what an hour, and leaves others theirs",
    async ({ what, network }) => {
      const ask = paperstage().asks[what];
      const busy = await askAll(ask, network + 1, () =>
        cloudflare("203.0.113.5"),
      );
      expect(busy).toEqual({ admitted: network, last: "rate-limited" });
      expect(
        await refusal(await ask(cloudflare("198.51.100.9"), network + 1)),
      ).toBeUndefined();
    },
  );

  it.each(ALL)(
    "behind a proxy the brain was not told about closes $what to nobody at $network, and everyone together stops at $together",
    async ({ what, network, together }) => {
      const { asks, clock } = paperstage();
      const ask = asks[what];
      const busy = (): Visitor => unnamed("203.0.113.5");
      expect(await askAll(ask, network, busy)).toMatchObject({
        admitted: network,
      });
      expect(
        await refusal(await ask(unnamed("198.51.100.9"), network)),
      ).toBeUndefined();

      const rest = together - network - 1;
      expect(await askAll(ask, rest + 1, busy, network + 1)).toEqual({
        admitted: rest,
        last: "rate-limited",
      });

      clock.now += HOUR;
      expect(await refusal(await ask(busy(), together + 1))).toBeUndefined();
    },
  );

  it.each(
    PAID.flatMap((paid) => [
      {
        ...paid,
        behind: "Cloudflare",
        visitor: (index: number): Visitor => cloudflare(`198.51.${index}.7`),
      },
      {
        ...paid,
        behind: "a proxy the brain was not told about",
        visitor: (index: number): Visitor => unnamed(`198.51.${index}.7`),
      },
    ]),
  )(
    "never has more $what done than the budget pays for, behind $behind",
    async ({ what, call, visitor }) => {
      const pays = 8;
      const budget = (PAID_CALL_COST_MICRO_USD[call] * pays) / 1_000_000;
      const { asks, paid } = paperstage(budget);
      expect(await askAll(asks[what], pays + 4, visitor)).toEqual({
        admitted: pays,
        last: "spent",
      });
      expect(paid.charged()).toBe(budget * 1_000_000);
    },
  );
});

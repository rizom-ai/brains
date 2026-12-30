import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setSystemTime,
} from "bun:test";
import type { Room } from "@brains/contracts";
import { RoomPlan } from "../src/room-plan";
import { RoomVault } from "../src/room-vault";
import { steppedRequest, type Proposal } from "../src/chat-request";
import { chatRequestState } from "../src/chat-request-machine";

const minute = 60_000;
const start = Date.UTC(2026, 0, 1, 9);
const owner = { userId: "ada", personId: "p" };
const dm: Room = {
  id: "!maria",
  name: "Maria",
  kind: "person",
  access: "ready",
  directRecipient: "@maria",
  people: [
    { id: "@me", is: "you", name: "Me" },
    { id: "@maria", name: "Maria" },
  ],
};
const answered: Room = {
  ...dm,
  recent: [
    {
      id: "$answer",
      from: "@maria",
      sentAt: start,
      preview: "Yes",
      mentioned: false,
      fresh: true,
      replyTo: "$receipt",
    },
  ],
};
const ask = {
  kind: "prepare",
  session: "chat",
  roomId: dm.id,
  recipient: "@maria",
  text: "Is the budget agreed?",
} as const;

let rows: Map<string, string>;
let plan: RoomPlan;

beforeEach(() => {
  setSystemTime(start);
  rows = new Map();
  plan = new RoomPlan(
    new RoomVault(
      {
        get: async (key): Promise<string | null> => rows.get(key) ?? null,
        setIfNotExists: async (key, value): Promise<boolean> =>
          !rows.has(key) && !!rows.set(key, value),
        compareAndSet: async (key, value, next): Promise<boolean> =>
          rows.get(key) === value && !!rows.set(key, next),
      },
      {
        seal: (text): string => text,
        open: (text): string => text,
      },
    ),
    undefined,
    async () => true,
  );
});
afterEach(() => {
  setSystemTime();
});

async function prepared(): Promise<Proposal> {
  const view = await plan.request(owner, [dm], ask);
  if (!view || view === "unconfirmed" || !view.proposal)
    throw new Error("Not prepared");
  return view.proposal;
}

const send = (id: string): { kind: "send"; session: string; id: string } => ({
  kind: "send",
  session: "chat",
  id,
});

const never = async (): Promise<string> => {
  throw new Error("Sent a second time");
};

/** The one record as it is stored. */
function stored(): Record<string, unknown> {
  const [row] = rows.values();
  const read: { requests: Record<string, unknown>[] } = JSON.parse(row ?? "{}");
  const [request] = read.requests;
  if (!request) throw new Error("No request stored");
  return request;
}

describe("a message to a colleague on its way", () => {
  it("keeps its record while it is being sent, however long that takes", async () => {
    const { id } = await prepared();
    setSystemTime(start + 9 * minute);

    await plan.request(owner, [dm], send(id), async () => {
      setSystemTime(start + 11 * minute);
      // Anything else that is asked drops what is past.
      await plan.request(owner, [dm], ask);
      return "$receipt";
    });

    expect(
      (await plan.change(owner, [answered], { kind: "read" }))?.replies,
    ).toMatchObject([{ id: "$answer", session: "chat" }]);
  });

  it("is not told as unsent, nor sent again, once nobody knows whether it arrived", async () => {
    const { id } = await prepared();
    expect(
      await plan.request(owner, [dm], send(id), async () => undefined),
    ).toBe("unconfirmed");

    setSystemTime(start + 11 * minute);
    expect(await plan.request(owner, [dm], send(id), never)).toBe(
      "unconfirmed",
    );
  });

  it("is sent no second time after the brain stopped while sending it", async () => {
    const { id } = await prepared();
    await plan
      .request(owner, [dm], send(id), async () => {
        throw new Error("The brain stopped");
      })
      .catch(() => undefined);

    setSystemTime(start + 11 * minute);
    expect(await plan.request(owner, [dm], send(id), never)).toBe(
      "unconfirmed",
    );
    expect(
      await plan.request(owner, [dm], { ...send(id), kind: "cancel" }),
    ).toBe("unconfirmed");
  });

  it("keeps none of its words once it left", async () => {
    const { id } = await prepared();
    expect(stored()["text"]).toBe(ask.text);
    let said: string | undefined;
    await plan.request(owner, [dm], send(id), async ({ text }) => {
      said = text;
      return undefined;
    });

    expect(said).toBe(ask.text);
    expect(stored()["text"]).toBe("");
  });

  it("answers the later of two yeses that it left already", async () => {
    const { id } = await prepared();
    let sent = 0;
    const deliver = async (): Promise<string> => {
      sent++;
      return "$receipt";
    };

    const answers = await Promise.all([
      plan.request(owner, [dm], send(id), deliver),
      plan.request(owner, [dm], send(id), deliver),
    ]);

    expect(sent).toBe(1);
    expect(answers).toContain("unconfirmed");
    expect(answers).not.toContain(null);
  });

  it("can no longer be sent ten minutes after it was prepared", async () => {
    const { id } = await prepared();
    setSystemTime(start + 11 * minute);

    expect(await plan.request(owner, [dm], send(id), never)).toBeNull();
  });
});

describe("a message as it is stored", () => {
  const request: Proposal = {
    id: "00000000-0000-4000-8000-000000000001",
    session: "chat",
    roomId: dm.id,
    recipient: "@maria",
    audience: "Maria",
    text: ask.text,
    claimed: false,
    expires: start + minute,
  };

  it.each([
    ["prepared", {}],
    // One whose outcome was not stored, as by an earlier release.
    ["sending", { claimed: true }],
    ["unconfirmed", { claimed: true, unconfirmed: true }],
    ["sent", { claimed: true, messageId: "$receipt", text: "" }],
  ] as const)("is %s by its fields, until its time is up", (state, fields) => {
    const stored = { ...request, ...fields };
    expect(chatRequestState(stored, start)).toBe(state);
    expect(chatRequestState(stored, start + minute)).toBe("expired");
  });

  it("is handed over from prepared alone, and its outcome told once", () => {
    const sending = steppedRequest(request, { step: "claim" }, start);
    if (!sending) throw new Error("Not handed over");
    const arrive = { step: "arrive", messageId: "$receipt" } as const;
    const doubt = { step: "doubt" } as const;
    expect(steppedRequest(request, arrive, start)).toBeUndefined();
    const ends = [arrive, doubt].map((write) =>
      steppedRequest(sending, write, start),
    );
    expect(ends).toEqual([
      expect.objectContaining({ messageId: "$receipt" }),
      expect.objectContaining({ unconfirmed: true }),
    ]);
    for (const left of [sending, ...ends])
      expect(
        left && steppedRequest(left, { step: "claim" }, start),
      ).toBeUndefined();
    for (const end of ends)
      for (const write of [arrive, doubt])
        expect(end && steppedRequest(end, write, start)).toBeUndefined();
  });
});

import { describe, expect, it } from "bun:test";
import type { BusResult, ConnectedBrains } from "@brains/contracts";
import { createMockAuthBackend } from "@brains/plugins/test";
import { Consultations } from "../src/consultation";
import type { ConsultationResponse } from "../src/consultation-contract";

type Lookup = () => Promise<BusResult<ConnectedBrains>>;
type Runtime = ConstructorParameters<typeof Consultations>[0];

const now = Date.parse("2026-09-01T12:00:00Z");
const question = "How should I plan my garden?";
const jo = { domain: "jo.example", name: "Jo" };
const unused = async (): Promise<never> => {
  throw new Error("An offer sends nothing");
};

/** Offers of one answered question, whose peers are looked up in turn. */
function offers(...lookups: Lookup[]): {
  offer: () => Promise<ConsultationResponse>;
  asked: () => number;
} {
  const waiting = [...lookups];
  const runtime: Runtime = {
    auth: () =>
      createMockAuthBackend({ resolveSession: async () => undefined }),
    hasOwner: () => true,
    request: async (contract) => {
      const lookup = waiting.shift();
      if (!lookup) throw new Error("Peers were looked up again");
      const result = await lookup();
      return result.status === "answered"
        ? { status: "answered", data: contract.response.parse(result.data) }
        : result;
    },
    agent: { chat: unused, confirmPendingAction: unused },
    conversations: { start: unused, get: unused },
  };
  const consultations = new Consultations(runtime, () => now);
  consultations.answered("conversation", question);
  return {
    offer: () =>
      consultations.handle(
        new Request("https://brain.test/api/chat/consultation"),
        { action: "offer", id: "conversation", question },
        3600,
      ),
    asked: () => lookups.length - waiting.length,
  };
}

const failed: Lookup = async () => ({
  status: "failed",
  error: { code: "handler_failed", message: "The database is locked" },
});
const unanswered: Lookup = async () => ({ status: "unavailable" });
const found: Lookup = async () => ({
  status: "answered",
  data: { brains: [jo] },
});

describe("the peers a consultation offers", () => {
  it.each<[string, Lookup]>([
    ["failed", failed],
    ["had nobody to answer it", unanswered],
  ])("are looked up again after a lookup that %s", async (_how, lookup) => {
    const { offer } = offers(lookup, found);
    expect(await offer()).toEqual({ state: "unavailable" });
    expect(await offer()).toEqual({
      state: "offer",
      peers: [jo],
      signedIn: false,
    });
  });

  it("are looked up again after a lookup that threw", async () => {
    const { offer } = offers(async () => {
      throw new Error("The bus has stopped");
    }, found);
    const stopped = await offer().catch((error: unknown) => error);
    expect(stopped).toBeInstanceOf(Error);
    expect(await offer()).toMatchObject({ state: "offer", peers: [jo] });
  });

  it("are looked up once when they were found, also when there are none", async () => {
    const some = offers(found);
    await Promise.all([some.offer(), some.offer()]);
    expect(await some.offer()).toMatchObject({ state: "offer" });
    expect(some.asked()).toBe(1);

    const none = offers(async () => ({
      status: "answered",
      data: { brains: [] },
    }));
    expect(await none.offer()).toEqual({ state: "unavailable" });
    expect(await none.offer()).toEqual({ state: "unavailable" });
    expect(none.asked()).toBe(1);
  });
});

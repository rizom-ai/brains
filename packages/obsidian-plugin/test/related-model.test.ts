import { describe, expect, it } from "bun:test";
import type { RelatedAnswer } from "@brains/vault-sync";
import {
  OtherBrainsAsking,
  OTHER_BRAINS_DWELL_MS,
  otherBrainsShown,
} from "../src/obsidian/related-model";

const OTHERS = [
  {
    brain: "yeehaa.io",
    results: [
      {
        address: "@yeehaa.io/post/tea",
        title: "Tea Ceremonies",
        url: "https://yeehaa.io/essays/tea",
        score: 0.8,
      },
    ],
  },
];

const answered: RelatedAnswer = {
  status: "ok",
  entries: [],
  others: OTHERS,
  notAnswering: ["slow.example"],
  busy: ["busy.example"],
};

/** The asking, with the option as set, a wait that ends when told, and the asks kept. */
function asking(
  on: boolean,
  answer: RelatedAnswer | undefined = answered,
): {
  asking: OtherBrainsAsking;
  asked: string[];
  waits: number[];
  setOn(value: boolean): void;
} {
  const asked: string[] = [];
  const waits: number[] = [];
  const state = { on };
  return {
    asked,
    waits,
    setOn: (value): void => {
      state.on = value;
    },
    asking: new OtherBrainsAsking({
      enabled: () => state.on,
      ask: async (path): Promise<RelatedAnswer | undefined> => {
        asked.push(path);
        return answer;
      },
      wait: async (ms): Promise<void> => {
        waits.push(ms);
      },
    }),
  };
}

/**
 * Related across brains, in Obsidian: what other brains hold near the open
 * note, asked only when the option is on, after 2 s on the note, and kept
 * until the note is saved.
 */
describe("asking other brains what they hold near a note", () => {
  it("asks nothing while the option is off", async () => {
    const off = asking(false);

    expect(await off.asking.forNote("tea.md", 1, () => true)).toBeUndefined();
    expect(off.asked).toEqual([]);
    expect(off.waits).toEqual([]);
  });

  it("asks after 2 s on the note, and shows each brain's entries, the busy and those not answering", async () => {
    const on = asking(true);

    const shown = await on.asking.forNote("tea.md", 1, () => true);

    expect(on.waits).toEqual([OTHER_BRAINS_DWELL_MS]);
    expect(OTHER_BRAINS_DWELL_MS).toBe(2_000);
    expect(on.asked).toEqual(["tea.md"]);
    expect(shown).toEqual({
      kind: "listed",
      entries: [
        {
          brain: "yeehaa.io",
          address: "@yeehaa.io/post/tea",
          title: "Tea Ceremonies",
        },
      ],
      busy: ["busy.example"],
      notAnswering: ["slow.example"],
    });
  });

  it("asks nothing about a note left within the 2 s", async () => {
    const on = asking(true);

    expect(await on.asking.forNote("tea.md", 1, () => false)).toBeUndefined();
    expect(on.asked).toEqual([]);
  });

  it("asks nothing when the option was turned off during the wait", async () => {
    const on = asking(true);
    const still = (): boolean => {
      on.setOn(false);
      return true;
    };

    expect(await on.asking.forNote("tea.md", 1, still)).toBeUndefined();
    expect(on.asked).toEqual([]);
  });

  it("keeps the answer until the note is saved, and does not ask a busy brain again in the meantime", async () => {
    const on = asking(true);

    await on.asking.forNote("tea.md", 1, () => true);
    const again = await on.asking.forNote("tea.md", 1, () => true);
    expect(on.asked).toEqual(["tea.md"]);
    expect(again).toMatchObject({ kind: "listed", busy: ["busy.example"] });

    // Saved: its modification time moved on.
    await on.asking.forNote("tea.md", 2, () => true);
    expect(on.asked).toEqual(["tea.md", "tea.md"]);
  });

  it("does not keep an answer that never came from the brain", async () => {
    const away = asking(true, { status: "offline" });

    // This brain's part of the panel says why; this section adds nothing.
    expect(await away.asking.forNote("tea.md", 1, () => true)).toBeUndefined();
    await away.asking.forNote("tea.md", 1, () => true);
    expect(away.asked).toEqual(["tea.md", "tea.md"]);
  });
});

describe("what the other brains section shows", () => {
  it("says no other brain holds anything near, when none does", () => {
    expect(
      otherBrainsShown({
        status: "ok",
        entries: [],
        others: [],
        notAnswering: [],
        busy: [],
      }),
    ).toEqual({ kind: "listed", entries: [], busy: [], notAnswering: [] });
  });

  it("lists the other brains on a brain that keeps no index of its own", () => {
    expect(
      otherBrainsShown({ status: "no-index", others: OTHERS }),
    ).toMatchObject({ kind: "listed", entries: [{ title: "Tea Ceremonies" }] });
  });

  it("says when the brain is from before it could ask other brains", () => {
    expect(otherBrainsShown({ status: "ok", entries: [] })).toEqual({
      kind: "says",
      text: "Your brain is from before it could ask other brains. Update it to use this.",
    });
  });

  it("adds nothing when the brain could not be asked: this brain's part says why", () => {
    expect(otherBrainsShown({ status: "not-in-brain" })).toBeUndefined();
    expect(otherBrainsShown({ status: "offline" })).toBeUndefined();
    expect(otherBrainsShown(undefined)).toBeUndefined();
  });
});

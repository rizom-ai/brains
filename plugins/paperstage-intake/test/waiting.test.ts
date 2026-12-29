import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT } from "../src/editor";
import { WAIT_LOGIC } from "../src/waiting";

interface Pending {
  id: string;
  alt: string;
  depth?: string;
  at: number;
}
interface Logic {
  waitSay(
    answer: { status: string; ahead?: number },
    doing: "Drawing" | "Writing",
    since: number,
    now: number,
    about?: string,
  ): string;
  stillComing(stored: unknown, now: number): Pending[];
  comingSay(
    states: { status: string; ahead?: number; since: number }[],
    now: number,
  ): string;
  WAIT_LIMIT_MS: number;
}

// The logic as the page runs it: the same text, evaluated.
const logic: Logic = new Function(
  `${WAIT_LOGIC}; return { waitSay, stillComing, comingSay, WAIT_LIMIT_MS };`,
)();

describe("what the page says while a drawing or an outline is on its way", () => {
  it("says how many wait ahead while it waits for a turn", () => {
    expect(
      logic.waitSay({ status: "waiting", ahead: 3 }, "Drawing", 0, 0),
    ).toBe("Waiting for a turn: 3 ahead of yours; several are done at once.");
    expect(
      logic.waitSay({ status: "waiting", ahead: 1 }, "Drawing", 0, 0),
    ).toBe("Waiting for a turn: 1 ahead of yours; several are done at once.");
    expect(
      logic.waitSay({ status: "waiting", ahead: 0 }, "Writing", 0, 0),
    ).toBe("Waiting for a turn: yours is next.");
  });

  it("counts the time once it runs", () => {
    expect(logic.waitSay({ status: "drawing" }, "Drawing", 0, 7_000)).toBe(
      "Drawing… 0:07. This takes about a minute.",
    );
    expect(logic.waitSay({ status: "writing" }, "Writing", 1_000, 83_000)).toBe(
      "Writing… 1:22. This takes about a minute.",
    );
  });

  it("says how long its own kind takes", () => {
    expect(
      logic.waitSay(
        { status: "writing" },
        "Writing",
        0,
        4_000,
        "about 15 seconds",
      ),
    ).toBe("Writing… 0:04. This takes about 15 seconds.");
  });
});

describe("Write it, while it writes", () => {
  it("counts from the moment it is asked, every second, not from the first answer", () => {
    const ask = EDITOR_SCRIPT.slice(
      EDITOR_SCRIPT.indexOf("const askWrite = () =>"),
    );
    expect(ask.slice(0, 1200)).toContain("startWriteClock()");
    expect(EDITOR_SCRIPT).toContain("setInterval(tickWriting, 1000)");
    expect(EDITOR_SCRIPT).not.toContain("Writing… this takes about a minute.");
    expect(EDITOR_SCRIPT).toContain('"about 15 seconds"');
  });
});

describe("several drawings on their way", () => {
  it("says the one as it is, and several as a count", () => {
    expect(logic.comingSay([{ status: "drawing", since: 0 }], 12_000)).toBe(
      "Drawing… 0:12. This takes about a minute.",
    );
    expect(
      logic.comingSay(
        [
          { status: "drawing", since: 0 },
          { status: "drawing", since: 5_000 },
          { status: "waiting", ahead: 2, since: 0 },
        ],
        12_000,
      ),
    ).toBe("3 on their way: 2 drawing, 1 waiting for a turn.");
    expect(
      logic.comingSay(
        [
          { status: "waiting", ahead: 0, since: 0 },
          { status: "waiting", ahead: 1, since: 0 },
        ],
        0,
      ),
    ).toBe("2 on their way: 2 waiting for a turn.");
    expect(logic.comingSay([], 0)).toBe("");
  });
});

describe("drawings remembered across a reload", () => {
  it("keeps the ones still on their way, and drops what is stale or malformed", () => {
    const now = 10_000_000;
    const fresh = { id: "drawn-a", alt: "a lighthouse", at: now - 60_000 };
    const strip = {
      id: "drawn-b",
      alt: "hills",
      depth: "far",
      at: now - 1_000,
    };
    const stale = {
      id: "drawn-c",
      alt: "old",
      at: now - logic.WAIT_LIMIT_MS - 1,
    };
    expect(
      logic.stillComing(
        [fresh, strip, stale, { id: 3 }, "x", { id: "drawn-d", at: now }],
        now,
      ),
    ).toEqual([fresh, strip]);
    expect(logic.stillComing("not a list", now)).toEqual([]);
    expect(logic.stillComing(null, now)).toEqual([]);
  });
});

describe("the editor's waiting", () => {
  it("polls without giving up while the job is alive, and resumes after a reload", () => {
    expect(EDITOR_SCRIPT).toContain("waitSay(");
    expect(EDITOR_SCRIPT).toContain("stillComing(");
    expect(EDITOR_SCRIPT).not.toContain("tries <= 1");
    expect(EDITOR_SCRIPT).toContain("comingSay(");
  });

  it("never claims a draw it stopped waiting for went uncounted", () => {
    expect(EDITOR_SCRIPT).toContain("stalled:");
    expect(EDITOR_SCRIPT).not.toContain("Drawing is paused for now.");
  });
});

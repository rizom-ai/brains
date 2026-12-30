import { describe, expect, it } from "bun:test";
import {
  openEditor,
  reply,
  type Answer,
  type Asked,
  type EditorPage,
} from "./editor-page";
import { z } from "@brains/utils/zod";
import { deckImporter } from "./deck-importer";

const TALK = "A talk about how brains work together";

/** Every way the page follows a visitor's job while the server works on it. */

const DRAWN = "drawn-0123456789ab";
const REDRAWN = "drawn-0123456789ab--print";
const PIECE = `# A boat\n<!-- .actor: src="${DRAWN}" alt="A boat" size="m" -->\n`;
const MINUTE = 60_000;
/** What a browser calls one ask. */
const askSchema = z.object({ ask: z.string().regex(/^[a-f0-9]{32}$/) });

interface Follower {
  /** Asks the server for the job, on a page that is ready for it. */
  start(page: EditorPage): Promise<void>;
  /** The job's address, once it is asked for. */
  job: string;
  done: unknown;
  /** Whether its result is there. */
  arrived(page: EditorPage): boolean;
  /** What the page says of the job. */
  says(page: EditorPage): string;
  failed: string;
  stalled: string;
}

const followers: Record<string, Follower> = {
  "a drawing": {
    start: async (page) => {
      await page.press("[data-starter-own]");
      page.fill("[data-draw] input", "a boat");
      await page.press("[data-draw] button");
    },
    job: `/paperstage/draw/${DRAWN}`,
    done: { status: "drawn", url: `/paperstage/drawn/${DRAWN}.webp` },
    arrived: (page) => page.text.value.includes(DRAWN),
    says: (page) => page.said("[data-draw-status]"),
    failed: "That didn't work; it isn't counted. Try again.",
    stalled: "That one is taking too long. Try again later.",
  },
  "a redraw": {
    start: async (page) => {
      await page.press("[data-starter-own]");
      await page.type(`---\nstage: riso\n---\n${PIECE}`);
      await page.press("[data-redraw-go]");
    },
    job: `/paperstage/draw/${REDRAWN}`,
    done: { status: "drawn", url: `/paperstage/drawn/${REDRAWN}.webp` },
    arrived: (page) => page.find("[data-redraw]").hidden,
    says: (page) => page.said("[data-redraw-say]"),
    failed: "That didn't work; it isn't counted. Try again.",
    stalled: "That one is taking too long. Try again later.",
  },
  "a written outline": {
    start: async (page) => {
      await page.press("[data-starter-own]");
      page.fill("[data-writer] textarea", TALK);
      await page.press("[data-writer-go]");
    },
    job: "/paperstage/write/outline-1",
    done: { status: "written", outline: "---\nstage: paper\n---\n# Written\n" },
    arrived: (page) => page.text.value.includes("# Written"),
    says: (page) => page.said("[data-writer-status]"),
    failed: "That one did not come out. Try describing your talk differently.",
    stalled: "That one is taking too long. Try again later.",
  },
  "a tidied deck": {
    start: async (page) => {
      await page.choose({ name: "deck.pptx", size: 10 });
      await page.press("[data-tidy-open]");
      await page.press("[data-tidy-go]");
    },
    job: "/paperstage/tidy/tidy-1",
    done: { status: "tidied", outline: "# Tidied\n" },
    arrived: (page) => page.text.value.includes("# Tidied"),
    says: (page) => page.said("[data-tidy-said]"),
    failed: "That one did not come out. Your outline is as it was.",
    stalled: "That one is taking too long. Try again later.",
  },
};

/** The page following a job, the server answering for it as `job` says each time. */
async function following(
  follower: Follower,
  job: () => Answer,
): Promise<EditorPage> {
  const page = await openEditor({
    importer: deckImporter("# My deck\n"),
    answers: ({ address, method }: Asked): Answer | undefined => {
      if (address === follower.job) return job();
      if (address.startsWith("/paperstage/drawings?"))
        return reply({
          pieces: { [DRAWN]: { family: "cut-paper", drawings: {} } },
        });
      if (method !== "POST") return undefined;
      if (address === "/paperstage/draw") return reply({ id: DRAWN });
      if (address === "/paperstage/redraw")
        return reply({
          drawings: [{ status: "drawing", id: REDRAWN, from: DRAWN }],
        });
      if (address === "/paperstage/write") return reply({ id: "outline-1" });
      if (address === "/paperstage/tidy") return reply({ id: "tidy-1" });
      return undefined;
    },
  });
  await follower.start(page);
  return page;
}

for (const [name, follower] of Object.entries(followers))
  describe(`following ${name}`, () => {
    for (const [trouble, answer] of Object.entries({
      "a 502 from the proxy": (): Answer =>
        new Response("<html>Bad gateway</html>", { status: 502 }),
      "a 503": (): Answer => reply({ error: "unavailable" }, 503),
      "a 429": (): Answer => reply({ error: "rate-limited" }, 429),
      "a lost connection": (): Answer => new Error("offline"),
      "a page of its host's that says not found": (): Answer =>
        new Response("<html>Not found</html>", { status: 404 }),
      "an answer it cannot read": (): Answer => new Response("<html>"),
    }))
      it(`waits out ${trouble}`, async () => {
        let asks = 0;
        const page = await following(follower, () => {
          asks += 1;
          return asks < 4 ? answer() : reply(follower.done);
        });
        await page.wait(9_000);
        expect(follower.arrived(page)).toBe(false);
        expect(follower.says(page)).not.toBe(follower.failed);
        await page.wait(6_000);
        expect(follower.arrived(page)).toBe(true);
      });

    it("ends when the server says it failed, or does not know it", async () => {
      for (const answer of [
        (): Answer => reply({ status: "failed" }),
        (): Answer => reply({ error: "not-found" }, 404),
      ]) {
        const page = await following(follower, answer);
        await page.wait(4_000);
        expect(follower.says(page)).toBe(follower.failed);
      }
    });

    it("stops asking after half an hour of no answer, and does not say it failed", async () => {
      let asks = 0;
      const page = await following(follower, () => {
        asks += 1;
        return reply({ error: "unavailable" }, 503);
      });
      await page.wait(31 * MINUTE);
      expect(follower.says(page)).toBe(follower.stalled);
      const asked = asks;
      await page.wait(5 * MINUTE);
      expect(asks).toBe(asked);
    }, 20_000);
  });

describe("the offer to draw a talk's pictures as its stage does", () => {
  it("is still made after the brain could not say what family they are in", async () => {
    let asks = 0;
    const page = await openEditor({
      answers: ({ address }) => {
        if (!address.startsWith("/paperstage/drawings?")) return undefined;
        asks += 1;
        return asks === 1
          ? reply({ error: "unavailable" }, 503)
          : reply({
              pieces: { [DRAWN]: { family: "cut-paper", drawings: {} } },
            });
      },
    });
    await page.press("[data-starter-own]");
    await page.type(`---\nstage: riso\n---\n${PIECE}`);
    expect(page.find("[data-redraw]").hidden).toBe(true);
    await page.type(`---\nstage: riso\n---\n${PIECE}\nMore words.\n`);
    expect(page.find("[data-redraw]").hidden).toBe(false);
    expect(page.said("[data-redraw-say]")).toBe("1 picture is cut paper");
    // Known now, they are not asked about again.
    await page.type(`---\nstage: riso\n---\n${PIECE}\nAnd more.\n`);
    expect(asks).toBe(2);
  });
});

describe("an ask whose answer was lost", () => {
  const POST = {
    "a drawing": {
      address: "/paperstage/draw",
      press: "[data-draw] button",
      id: DRAWN,
    },
    "a written outline": {
      address: "/paperstage/write",
      press: "[data-writer-go]",
      id: "outline-1",
    },
    "a tidied deck": {
      address: "/paperstage/tidy",
      press: "[data-tidy-go]",
      id: "tidy-1",
    },
  };

  for (const [name, { address, press, id }] of Object.entries(POST))
    it(`is the same ask when it is made again: ${name}`, async () => {
      const follower = followers[name];
      if (!follower) throw new Error(name);
      const page = await openEditor({
        importer: deckImporter("# My deck\n"),
        answers: (asked) => {
          if (asked.address === follower.job) return reply(follower.done);
          if (asked.address !== address || asked.method !== "POST")
            return undefined;
          return names().length === 1 ? new Error("offline") : reply({ id });
        },
      });
      const names = (): unknown[] =>
        page.asked.flatMap((asked) =>
          asked.address === address && asked.method === "POST"
            ? [askSchema.parse(asked.body).ask]
            : [],
        );
      await follower.start(page);
      expect(follower.says(page)).toBe(follower.failed);

      await page.press(press);
      await page.wait(4_000);
      expect(follower.arrived(page)).toBe(true);
      expect(names()).toHaveLength(2);
      expect(names()[1]).toBe(names()[0]);

      // Answered, it is done with: the next one is an ask of its own.
      await follower.start(page);
      expect(names()).toHaveLength(3);
      expect(names()[2]).not.toBe(names()[0]);
    });
});

describe("waiting for the mailed link to be opened", () => {
  const ACCESS = "/paperstage/draw/access";

  /** A page whose visitor asked for a drawing and was mailed a link, the brain answering `status` each time it is asked whether they are signed in. */
  async function mailed(
    status: (asks: number) => Answer,
  ): Promise<{ page: EditorPage; asks: () => number }> {
    let asks = 0;
    const page = await openEditor({
      answers: ({ address, method }): Answer | undefined => {
        if (address === ACCESS && method === "POST")
          return reply({ status: "sent" });
        if (address === ACCESS) return status((asks += 1));
        if (address === "/paperstage/draw/code")
          return reply({ status: "verified" });
        if (address === "/paperstage/draw")
          return reply({ error: "email-needed" }, 403);
        return undefined;
      },
    });
    await page.press("[data-starter-own]");
    page.fill("[data-draw] input", "a boat");
    await page.press("[data-draw] button");
    page.fill("[data-draw-access] input[type=email]", "maker@example.com");
    await page.press("[data-access-send]");
    return { page, asks: () => asks };
  }

  it("goes on through a lost connection, and an answer it cannot read", async () => {
    const { page } = await mailed((asks) => {
      if (asks === 1) return new Error("offline");
      if (asks === 2) return new Response("<html>Bad gateway</html>");
      if (asks === 3) return reply({ error: "unavailable" }, 503);
      return reply({ verified: true, left: 10 });
    });
    await page.wait(13_000);
    expect(page.find("[data-draw-access]").hidden).toBe(false);
    await page.wait(4_000);
    expect(page.find("[data-draw-access]").hidden).toBe(true);
    expect(page.said("[data-draw-status]")).toBe("You can draw now.");
  });

  it("ends when the link was not opened in ten minutes, and when the code was used instead", async () => {
    const late = await mailed(() => new Error("offline"));
    await late.page.wait(11 * MINUTE);
    expect(late.asks()).toBe(150);

    const coded = await mailed(() => reply({ verified: false }));
    await coded.page.wait(5_000);
    expect(coded.asks()).toBe(1);
    coded.page.fill("[data-access-code] input", "123456");
    await coded.page.press("[data-access-code-send]");
    expect(coded.page.find("[data-draw-access]").hidden).toBe(true);
    await coded.page.wait(MINUTE);
    expect(coded.asks()).toBe(1);
  }, 20_000);
});

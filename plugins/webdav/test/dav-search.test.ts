import { describe, expect, it } from "bun:test";
import { doc, drive, type As } from "./drive";
import { fakeBrain, type FakeBrain } from "./fake-brain";
import { entity } from "./fake-reader";

const SYNC = { "x-brain-sync": "1" };
const laptop: As = { user: "laptop" };

function library(): FakeBrain {
  const brain = fakeBrain(
    [
      entity("note", "tea", { content: doc("Tea") }),
      entity("post", "brewing", {
        content: doc("Brewing"),
        metadata: { title: "Brewing well" },
      }),
      entity("post", "board-only", {
        content: doc("Board"),
        visibility: "restricted",
      }),
    ],
    ["note", "post", "conflict"],
  );
  brain.searched.answer = [
    {
      entityType: "post",
      entityId: "brewing",
      score: 0.9,
      excerpt: "How to brew",
    },
    {
      entityType: "post",
      entityId: "board-only",
      score: 0.8,
      excerpt: "Board",
    },
    { entityType: "note", entityId: "tea", score: 0.5, excerpt: "Tea" },
    { entityType: "note", entityId: "gone", score: 0.4, excerpt: "Gone" },
  ];
  return brain;
}

async function results(
  response: Response,
): Promise<Array<Record<string, unknown>>> {
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !("results" in body) ||
    !Array.isArray(body.results)
  ) {
    throw new Error("Not a search answer");
  }
  return body.results;
}

/**
 * A sync client searches the brain by meaning: the drive answers with each
 * entry found as the file it is on the drive, so the client can open it.
 */
describe("searching the brain from a sync client", () => {
  it("answers each entry found as its file, title, type, score and excerpt", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("GET", "/dav/.brain/search?q=brew%20tea", {
      as: laptop,
      headers: SYNC,
    });

    expect(response.status).toBe(200);
    expect(await results(response)).toEqual([
      {
        path: "post/brewing.md",
        title: "Brewing well",
        entityType: "post",
        score: 0.9,
        excerpt: "How to brew",
      },
      {
        path: "tea.md",
        title: "tea",
        entityType: "note",
        score: 0.5,
        excerpt: "Tea",
      },
    ]);
  });

  it("asks as the person may see, among entries with text, at most twenty-five", async () => {
    const brain = library();
    const dav = drive(brain);

    await dav("GET", "/dav/.brain/search?q=tea&limit=500", {
      as: laptop,
      headers: SYNC,
    });
    await dav("GET", "/dav/.brain/search?q=tea", { as: laptop, headers: SYNC });

    // The types left out, not those kept: types that opted out of broad
    // search, such as language versions, stay out as the brain keeps them.
    expect(brain.searched.asked).toEqual([
      {
        query: "tea",
        options: {
          limit: 25,
          excludeTypes: ["conflict"],
          visibilityScope: "shared",
        },
      },
      {
        query: "tea",
        options: {
          limit: 10,
          excludeTypes: ["conflict"],
          visibilityScope: "shared",
        },
      },
    ]);
  });

  it("leaves out what the person may not see", async () => {
    const brain = library();
    const dav = drive(brain);

    const found = await results(
      await dav("GET", "/dav/.brain/search?q=tea", {
        as: laptop,
        headers: SYNC,
      }),
    );

    expect(found.map((one) => one["path"])).not.toContain("post/board-only.md");
  });

  it("asks for a query", async () => {
    const dav = drive(library());

    const response = await dav("GET", "/dav/.brain/search", {
      as: laptop,
      headers: SYNC,
    });

    expect(response.status).toBe(400);
  });
});

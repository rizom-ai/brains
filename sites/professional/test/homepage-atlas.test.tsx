import { describe, expect, it } from "bun:test";
import { atlasEntityTypeSchema } from "@brains/site-atlas";
import { renderToStaticMarkup } from "react-dom/server";
import type { BaseEntity } from "@brains/plugins";
import { loadHomepageAtlas } from "../src/datasources/homepage-atlas";
import {
  HomepageListLayout,
  type HomepageListData,
} from "../src/templates/homepage-list";
import { professionalProfileSchema } from "../src/schemas";
import type {
  HomepageAtlasData,
  HomepageOpeningContent,
} from "@brains/site-atlas";

function entity(
  entityType: string,
  id: string,
  metadata: Record<string, unknown>,
  content = `# ${String(metadata["title"] ?? id)}`,
): BaseEntity {
  return {
    id,
    entityType,
    visibility: "public",
    content,
    metadata,
    contentHash: id,
    created: "2026-01-01T00:00:00.000Z",
    updated: "2026-01-01T00:00:00.000Z",
  };
}

/** What the build's scoped entity service returns: drafts are already gone. */
const listed: Record<string, BaseEntity[]> = {
  topic: [entity("topic", "institutions", {}, "# New institutions")],
  post: [
    entity("post", "hiding", {
      title: "Hiding in Plain Sight",
      slug: "hiding-in-plain-sight",
      publishedAt: "2026-06-03T09:00:00.000Z",
    }),
  ],
  deck: [
    entity("deck", "living", {
      title: "Organizations as Living Systems",
      slug: "organizations-as-living-systems",
      publishedAt: "2026-04-27T09:00:00.000Z",
    }),
  ],
  "case-study": [
    entity("case-study", "lefthoek", {
      title: "Lefthoek",
      slug: "lefthoek",
      year: 2020,
    }),
  ],
  base: [entity("base", "scratch", { title: "Scratch note" })],
};

function point(
  entityType: string,
  entityId: string,
  x: number,
  y: number,
): {
  entityType: string;
  entityId: string;
  coordinates: [number, number];
  distanceToOrigin: number;
} {
  return { entityType, entityId, coordinates: [x, y], distanceToOrigin: 0 };
}

const projection = {
  points: [
    point("topic", "institutions", 0, 0),
    point("post", "hiding", 0.02, 0.01),
    point("post", "the-machine-finds-the-cracks", 0.03, 0.02),
    point("deck", "living", -0.02, 0.02),
    point("case-study", "lefthoek", 4, 4),
    point("base", "scratch", 0.01, -0.01),
  ],
};

function source(
  project: Parameters<
    typeof loadHomepageAtlas
  >[0]["semantic"]["project"] = async () => projection,
): Parameters<typeof loadHomepageAtlas>[0] {
  return {
    semantic: { project },
    sourceTypes: async () =>
      Object.keys(listed).filter((type) => type !== "topic"),
    entityService: {
      listEntities: async ({ entityType }) => listed[entityType] ?? [],
      // A small corpus: the map draws all of it.
      countEntities: async ({ entityType }) =>
        (listed[entityType] ?? []).length,
      nearestToEntity: async () => [],
      getEntity: async () => null,
    },
  };
}

describe("homepage atlas data", () => {
  it("asks for every published piece, however large the corpus", async () => {
    const requested: { entityType: string; entityId: string }[][] = [];
    const large = source(async (request) => {
      requested.push(request.entities ?? []);
      return projection;
    });
    large.entityService.countEntities = async (): Promise<number> => 5000;
    await loadHomepageAtlas(large);

    const published = atlasEntityTypeSchema.options
      .flatMap((entityType) => listed[entityType] ?? [])
      .map((entity) => `${entity.entityType}:${entity.id}`);
    const asked = (requested[0] ?? []).map(
      ({ entityType, entityId }) => `${entityType}:${entityId}`,
    );
    expect(published.length).toBeGreaterThan(0);
    for (const key of published) expect(asked).toContain(key);
  });

  it("places only published essays, talks and projects, with what links need", async () => {
    const atlas = await loadHomepageAtlas(source());
    const ids = atlas?.items.map((item) => `${item.entityType}:${item.id}`);
    expect(ids?.sort()).toEqual([
      "case-study:lefthoek",
      "deck:living",
      "post:hiding",
    ]);
    const essay = atlas?.items.find((item) => item.id === "hiding");
    expect(essay?.metadata.slug).toBe("hiding-in-plain-sight");
    expect(essay?.title).toBe("Hiding in Plain Sight");
    expect(essay?.year).toBe(2026);
    expect(atlas?.items.find((item) => item.id === "lefthoek")?.year).toBe(
      2020,
    );
    for (const item of atlas?.items ?? []) {
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.x).toBeLessThanOrEqual(1);
    }
  });

  it("marks the most recently published piece as the latest, and only it", async () => {
    const atlas = await loadHomepageAtlas(source());
    expect(
      atlas?.items.filter((item) => item.latest).map((item) => item.id),
    ).toEqual(["hiding"]);
  });

  it("keeps a territory only while it holds a shown item", async () => {
    const atlas = await loadHomepageAtlas(source());
    expect(atlas?.zones.map((zone) => zone.name)).toEqual(["New institutions"]);
    // Counts shown items only: the projected draft next to it is not one.
    const filed = atlas?.items.filter((item) => item.zoneId === "institutions");
    expect(filed?.length).toBeGreaterThan(0);
    expect(atlas?.zones[0]?.members).toBe(filed?.length);
  });

  it("omits the map when the projection is unavailable", async () => {
    const failing = source(async () => {
      throw new Error("embeddings disabled");
    });
    expect(await loadHomepageAtlas(failing)).toBeNull();
  });

  it("omits the map when nothing published is projected", async () => {
    const empty = source(async () => ({
      points: [point("topic", "institutions", 0, 0)],
    }));
    expect(await loadHomepageAtlas(empty)).toBeNull();
  });
});

const atlas: HomepageAtlasData = {
  zones: [
    {
      id: "institutions",
      name: "New institutions",
      x: 0.5,
      y: 0.4,
      members: 2,
    },
  ],
  items: [
    {
      id: "hiding",
      entityType: "post",
      content: "",
      metadata: { slug: "hiding-in-plain-sight" },
      title: "Hiding in Plain Sight",
      year: 2026,
      x: 0.52,
      y: 0.42,
      zoneId: "institutions",
      url: "/essays/hiding-in-plain-sight",
      typeLabel: "Essay",
      latest: false,
    },
    {
      id: "lefthoek",
      entityType: "case-study",
      content: "",
      metadata: { slug: "lefthoek" },
      title: "Lefthoek",
      year: 2020,
      x: 0.9,
      y: 0.9,
      zoneId: null,
      url: "/projects/lefthoek",
      typeLabel: "Project",
      latest: false,
    },
    {
      id: "offcourse",
      entityType: "case-study",
      content: "",
      metadata: { slug: "offcourse" },
      title: "Offcourse",
      year: 2013,
      x: 0.05,
      y: 0.6,
      zoneId: null,
      url: "/projects/offcourse",
      typeLabel: "Project",
      latest: false,
    },
  ],
};

const page: HomepageListData = {
  profile: professionalProfileSchema.parse({
    name: "Jan Hein Hoogstad",
    description: "Short metadata description",
    tagline: "Existing headline",
  }),
  posts: [],
  decks: [],
  postsListUrl: "/essays",
  decksListUrl: "/presentations",
  sections: {},
  cta: {
    heading: "Keep in touch",
    buttonText: "Email",
    buttonLink: "mailto:owner@example.com",
  },
  homepageOpening: true,
  opening: {
    title: "Building something inhabitable.",
    introduction: "I work on how institutions hold what they know.",
    topics: ["Someone who carries a lot is about to leave"],
    contactUrl: "https://yeehaa.test/contact",
    topicsHeading: "Pick a thread",
    contactLabel: "Write to me",
    contactNote: "I read these myself.",
    mapCaption: "My published work, by topic",
    faqHeading: null,
  },
};

const opening: HomepageOpeningContent = page.opening ?? {
  title: null,
  introduction: null,
  topics: [],
  topicsHeading: null,
  contactLabel: null,
  contactNote: null,
  mapCaption: null,
  faqHeading: null,
  contactUrl: null,
};

describe("atlas homepage", () => {
  it("places the owner's published FAQs under the atlas, in their words", () => {
    const html = renderToStaticMarkup(
      <HomepageListLayout
        {...page}
        opening={{ ...opening, faqHeading: "Asked before" }}
        atlas={atlas}
        faqs={[{ id: "q", question: "What is it?", answer: "**This**." }]}
      />,
    );
    expect(html.indexOf('data-atlas=""')).toBeLessThan(
      html.indexOf("data-atlas-faqs"),
    );
    expect(html).toContain("<h2>Asked before</h2>");
    expect(html).toContain("<summary>What is it?</summary>");
    expect(
      renderToStaticMarkup(<HomepageListLayout {...page} atlas={atlas} />),
    ).not.toContain("data-atlas-faqs");
  });

  it("replaces the hero and the lists with the atlas when the opening loads", () => {
    const html = renderToStaticMarkup(
      <HomepageListLayout {...page} atlas={atlas} />,
    );
    expect(html).toContain('data-atlas=""');
    expect(html).toContain("Building something inhabitable.");
    expect(html).not.toContain("Existing headline");
    expect(html).not.toContain("View all essays");
  });
});

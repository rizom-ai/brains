import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { loadExpertisePages } from "../src/datasources/expertise-pages";
import {
  HomepageListLayout,
  type HomepageListData,
} from "../src/templates/homepage-list";
import { professionalProfileSchema } from "../src/schemas";
import { installedSite } from "./install-site";

const expertise = ["Living Systems & Care", "The thing you're best at"];

/** A brain's public entries: these topics, when it has the topic type. */
function brainWith(
  topics: string[],
  types: string[] = ["topic"],
): Parameters<typeof loadExpertisePages>[0] {
  return {
    getEntityTypes: (): string[] => types,
    getEntity: async ({ entityType, id }): Promise<{ id: string } | null> => {
      if (!types.includes(entityType)) throw new Error("Unknown entity type");
      return topics.includes(id) ? { id } : null;
    },
  };
}

describe("expertise on the professional homepage", () => {
  it("finds the topic an area of expertise names, and leaves the rest out", async () => {
    expect(
      await loadExpertisePages(brainWith(["living-systems-care"]), expertise),
    ).toEqual([
      {
        subject: "Living Systems & Care",
        id: "living-systems-care",
        entityType: "topic",
        content: "",
        metadata: { slug: "living-systems-care" },
      },
    ]);
  });

  it("finds no pages on a brain without topics", async () => {
    expect(await loadExpertisePages(brainWith([], []), expertise)).toEqual([]);
  });

  // The build adds the address, then reads the data by the same schema again.
  it("keeps the address the build adds to a page", async () => {
    const template = installedSite("/tmp/test-professional-expertise-links")
      .getTemplates()
      .get("professional-site:homepage-list");
    const [page] = await loadExpertisePages(
      brainWith(["living-systems-care"]),
      expertise,
    );
    const url = "/topics/living-systems-care";
    const data = {
      profile: { name: "Owner", expertise },
      posts: [],
      decks: [],
      postsListUrl: "/posts",
      decksListUrl: "/decks",
      sections: {},
      cta: null,
    };

    expect(
      template?.schema.parse({ ...data, expertisePages: [page] }),
    ).toMatchObject({ expertisePages: [{ url: null }] });
    expect(
      template?.schema.parse({ ...data, expertisePages: [{ ...page, url }] }),
    ).toMatchObject({ expertisePages: [{ url }] });
  });

  it("links the areas that have a page and shows the others as text", () => {
    const page: HomepageListData = {
      profile: professionalProfileSchema.parse({ name: "Owner", expertise }),
      posts: [],
      decks: [],
      postsListUrl: "/posts",
      decksListUrl: "/decks",
      sections: {},
      cta: null,
      expertisePages: [
        {
          subject: "Living Systems & Care",
          url: "/topics/living-systems-care",
        },
      ],
    };

    const html = renderToStaticMarkup(<HomepageListLayout {...page} />);

    expect(html.match(/href="\/topics\/[^"]*"/g)).toEqual([
      'href="/topics/living-systems-care"',
    ]);
    expect(html).toContain("The thing you&#x27;re best at");
  });
});

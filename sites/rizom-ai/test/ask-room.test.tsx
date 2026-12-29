/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { placeNetwork } from "../src/story/network";
import { z } from "@rizom/site";
import {
  type AskRoomData,
  askRoomSchema,
  askRoomTemplate,
} from "../src/ask-room";

const AskRoom = z
  .custom<React.ComponentType<AskRoomData>>(
    (value) => typeof value === "function",
  )
  .parse(askRoomTemplate.layout?.component);

const map = {
  center: { kind: "identity" },
  nodes: [
    {
      id: "becca",
      slug: "becca-rizom-ai",
      name: "Becca",
      kind: "person",
      status: "approved",
      tags: ["Design", "Practice"],
      distance: 0.58,
      bearing: 120,
    },
    {
      id: "team",
      slug: "team-rizom-ai",
      name: "Core Team",
      kind: "team",
      status: "approved",
      tags: [],
      distance: 0.3,
      bearing: 200,
    },
    {
      id: "org",
      slug: "mindinn-rizom-ai",
      name: "Mindinn",
      kind: "organization",
      status: "approved",
      tags: [],
      distance: 0.58,
      bearing: 186,
    },
  ],
  clusters: [],
  sightings: [],
  distanceRange: { min: 0.3, max: 0.58 },
  pendingCount: 3,
};

function render(
  overrides: Record<string, unknown> = {},
): InstanceType<typeof Window>["document"] {
  const { document } = new Window();
  document.body.innerHTML = renderToStaticMarkup(
    <AskRoom {...askRoomSchema.parse({ ...map, ...overrides })} />,
  );
  return document;
}

describe("the Ask room on /ask", () => {
  test("is a public template over the live map with its own authored words", () => {
    expect(askRoomTemplate.name).toBe("ask-room");
    expect(askRoomTemplate.dataSourceId).toBe("rizom:opening");
    expect(askRoomTemplate.requiredPermission).toBe("public");
    expect(askRoomTemplate.overlayFormatter).toBeDefined();
    const page = render({
      cap: "Questions",
      claim: "Ask what you like",
      body: "The connected brains answer.",
    });
    expect(page.querySelector(".eyebrow")?.textContent).toBe("Questions");
    expect(page.querySelector("h1")?.textContent).toBe("Ask what you like");
    expect(page.querySelector(".lede")?.textContent).toBe(
      "The connected brains answer.",
    );
  });

  test("keeps the guest host, its script and drafted questions instead of submitting on click", () => {
    const question = "What changes when a brain is yours?";
    const page = render({
      topics: [question],
      prompt: "What’s on your mind?",
      askBox: true,
    });
    expect(
      page
        .querySelector("[data-ask-column] [data-ask-box] textarea")
        ?.getAttribute("placeholder"),
    ).toBe("What’s on your mind?");
    expect(
      page.querySelector("[data-ask-fill]")?.getAttribute("data-ask-fill"),
    ).toBe(question);
    expect(page.querySelector("[data-kept-questions]")).toBeNull();
    expect(
      page.querySelector('script[src="/ask/assets/box.js"][defer]'),
    ).not.toBeNull();
  });

  test("draws a lendable network with one keyboard-accessible profile and one signal path per visible Brain", () => {
    const page = render();
    const network = placeNetwork(askRoomSchema.parse(map));
    expect(
      page.querySelector("[data-ask-drawing] .net-stem")?.children,
    ).toHaveLength(0);
    expect(page.querySelector("[data-ask-leads]")).toBeNull();
    expect(page.querySelector(".net-origin")?.getAttribute("aria-label")).toBe(
      "Rizom",
    );
    expect(page.querySelectorAll(".net-habitat circle")).toHaveLength(3);
    expect(page.querySelectorAll("[data-ask-mark]")).toHaveLength(3);
    for (const brain of network.brains) {
      const mark = page.querySelector(`[data-ask-mark="${brain.id}"]`);
      expect(mark?.getAttribute("data-kind")).toBe(brain.kind);
      expect(mark?.getAttribute("data-align")).toBe(brain.align);
      const link = mark?.querySelector("a");
      expect(link?.getAttribute("href")).toBe(`/agents/${brain.slug}`);
      expect(link?.getAttribute("aria-label")).toBe(brain.name);
      expect(link?.closest('[aria-hidden="true"], [tabindex="-1"]')).toBeNull();
      expect(link?.querySelector(".net-name")?.textContent).toBe(brain.name);
    }
    for (const { branches } of network.tendrils) {
      for (const { id, route } of branches) {
        const reply = page.querySelector(`.net-reply[data-brain="${id}"]`);
        expect(reply?.querySelector(".net-thread")?.getAttribute("d")).toBe(
          route,
        );
        expect(
          reply?.querySelector(".net-thread")?.getAttribute("pathLength"),
        ).toBe("1");
        expect(reply?.querySelector(".net-pulse")?.getAttribute("d")).toBe(
          route,
        );
      }
    }
    expect(
      page
        .querySelector('[data-ask-mark="becca"]')
        ?.getAttribute("data-topics"),
    ).toBe("Design · Practice");
    expect(page.querySelector(".eyebrow")?.textContent).toBe(
      "3 connected Brains",
    );
    expect(page.querySelector("h1")?.textContent).toBe("Ask Rizom.");
    expect(page.querySelector(".ask-intro")?.textContent).toContain(
      "Start with Rizom’s published work.",
    );
  });

  test("without a projection or drafted topics keeps the field and offers a place for published questions", () => {
    const page = render({ nodes: [] });
    expect(page.querySelector("[data-ask-drawing]")).toBeNull();
    expect(page.querySelector("textarea")?.getAttribute("placeholder")).toBe(
      "What would you like to know?",
    );
    expect(page.querySelector("[data-kept-questions]")?.children).toHaveLength(
      0,
    );
  });
});

import { describe, expect, it } from "bun:test";
import {
  RouteDefinitionSchema,
  type RouteDefinition,
} from "@brains/site-composition";
import { startSectionCopy } from "../../src/lib/start-section-copy";

/**
 * A page whose copy is the brain's has each section's default text written
 * once (docs/plans/site-copy-in-the-brain.md). After that the brain's text is
 * the only one.
 */
const route = (copy?: "brain"): RouteDefinition =>
  RouteDefinitionSchema.parse({
    id: "contact",
    path: "/contact",
    title: "Contact",
    description: "",
    ...(copy && { copy }),
    sections: [
      { id: "intro", template: "talk:intro", content: { text: "Hello" } },
      { id: "rows", template: "talk:rows", content: { text: "Mail" } },
      { id: "live", template: "talk:live", dataQuery: {}, content: { a: 1 } },
      { id: "empty", template: "talk:empty" },
    ],
  });

interface Brain {
  saved: Map<string, string>;
  started: Set<string>;
  warnings: string[];
}

function brain(saved: Record<string, string> = {}): Brain {
  return {
    saved: new Map(Object.entries(saved)),
    started: new Set(),
    warnings: [],
  };
}

const start = (
  b: Brain,
  routes: RouteDefinition[],
  write: (template: string, content: unknown) => Promise<string> = async (
    _template,
    content,
  ) => JSON.stringify(content),
): Promise<string[]> =>
  startSectionCopy({
    routes: () => routes,
    isStarted: async (id) => b.started.has(id),
    remember: async (id) => {
      b.started.add(id);
    },
    hasText: async (id) => b.saved.has(id),
    write,
    create: async (id, body) => {
      b.saved.set(id, body);
    },
    warn: (message) => b.warnings.push(message),
  });

describe("starting a page's copy in the brain", () => {
  it("writes each section's default once, and leaves live and empty sections alone", async () => {
    const b = brain();
    expect(await start(b, [route("brain")])).toEqual([
      "contact:intro",
      "contact:rows",
    ]);
    expect(Object.fromEntries(b.saved)).toEqual({
      "contact:intro": '{"text":"Hello"}',
      "contact:rows": '{"text":"Mail"}',
    });
    expect([...b.started]).toEqual(["contact:intro", "contact:rows"]);
    expect(await start(b, [route("brain")])).toEqual([]);
  });

  it("writes nothing for a page whose copy is still the site package's", async () => {
    const b = brain();
    expect(await start(b, [route()])).toEqual([]);
    expect(b.saved.size).toBe(0);
    expect(b.started.size).toBe(0);
  });

  it("keeps a text the brain already has, and does not bring back one deleted since", async () => {
    const b = brain({ "contact:intro": "Ours" });
    expect(await start(b, [route("brain")])).toEqual(["contact:rows"]);
    expect(b.saved.get("contact:intro")).toBe("Ours");
    b.saved.delete("contact:rows");
    expect(await start(b, [route("brain")])).toEqual([]);
    expect(b.saved.has("contact:rows")).toBe(false);
  });

  it("goes on past a default that cannot be written, and tries it again next time", async () => {
    const b = brain();
    expect(
      await start(b, [route("brain")], async (template) => {
        if (template === "talk:intro") throw new Error("does not read back");
        return "ok";
      }),
    ).toEqual(["contact:rows"]);
    expect(b.warnings).toHaveLength(1);
    expect(b.started.has("contact:intro")).toBe(false);
    expect(await start(b, [route("brain")])).toEqual(["contact:intro"]);
  });
});

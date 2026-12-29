import { describe, expect, it } from "bun:test";
import {
  bodyFieldsOfAdapter,
  changedBrainOwnedFields,
  editableFieldsOf,
} from "@brains/entity-service";
import { createMockShell } from "@brains/plugins/test";
import {
  createAgentContent,
  type CreateAgentContentInput,
} from "../src/lib/agent-content";
import { agentBodyFieldsSchema } from "../src/schemas/agent";
import { agentDiscoveryPlugins } from "./agent-discovery-plugins";

/**
 * An agent's body is three fields: its about and skills, which its peer's
 * card states, and the owner's own notes. The type presents them as fields
 * beside its header, so an editor shows the card's read-only and takes only
 * the notes.
 */

const card: CreateAgentContentInput = {
  name: "Mira Okafor",
  kind: "person",
  organization: "Tidewater Lab",
  brainName: "Mira's Brain",
  url: "https://mira.example",
  brainDid: "did:web:mira.example",
  status: "approved",
  discoveredAt: "2026-03-31T00:00:00.000Z",
  about: "Studies how coastal towns plan for\nrising water.",
  skills: [
    {
      name: "Flood mapping",
      description: "Reads elevation data into flood maps",
      tags: ["maps", "water"],
    },
    { name: "Grant writing", description: "Drafts proposals", tags: [] },
  ],
  notes: "Met at the harbor session.",
};

function widget(field: { meta(): unknown }): unknown {
  const meta = field.meta();
  return typeof meta === "object" && meta !== null
    ? Reflect.get(meta, "studioWidget")
    : undefined;
}

async function agentAdapter(): Promise<
  ReturnType<
    ReturnType<
      ReturnType<typeof createMockShell>["getEntityRegistry"]
    >["getAdapter"]
  >
> {
  const shell = createMockShell();
  for (const plugin of agentDiscoveryPlugins()) await plugin.register(shell);
  return shell.getEntityRegistry().getAdapter("agent");
}

describe("an agent's body fields", () => {
  it("are its about, skills and notes", async () => {
    const schema = (await agentAdapter()).bodyFieldsSchema;
    expect(Object.keys(schema?.shape ?? {})).toEqual([
      "about",
      "skills",
      "notes",
    ]);
  });

  it("show what the peer's card states as facts", async () => {
    expect((await agentAdapter()).bodyFieldsSchema).toBe(agentBodyFieldsSchema);
    const { about, skills } = agentBodyFieldsSchema.shape;
    expect(widget(about)).toBe("provenance");
    expect(widget(skills)).toBe("provenance");
  });

  it("leave a caller only the notes to set", async () => {
    const schema = (await agentAdapter()).bodyFieldsSchema;
    if (!schema) throw new Error("The agent type presents no body fields");
    expect(Object.keys(editableFieldsOf(schema).shape)).toEqual(["notes"]);
  });

  it("are read from a stored agent document", async () => {
    const fields = (await agentAdapter()).documentBodyFields;
    expect(fields?.read(createAgentContent(card))).toEqual({
      about: card.about,
      skills: card.skills,
      notes: card.notes,
    });
  });

  it("write the notes and leave the about and skills as stored", async () => {
    const fields = (await agentAdapter()).documentBodyFields;
    const stored = createAgentContent(card);
    const written = fields?.write(stored, {
      about: card.about,
      skills: card.skills,
      notes: "Introduced me to the harbor board.",
    });
    expect(written).toBe(
      createAgentContent({
        ...card,
        notes: "Introduced me to the harbor board.",
      }),
    );
    expect(written).toBe(
      stored.replace(
        "Met at the harbor session.",
        "Introduced me to the harbor board.",
      ),
    );
  });

  it("write a document that reads as it did, its notes aside", async () => {
    const fields = (await agentAdapter()).documentBodyFields;
    const stored = createAgentContent(card);
    expect(fields?.write(stored, fields.read(stored))).toBe(stored);
  });

  it("drop the notes a write leaves out", async () => {
    const fields = (await agentAdapter()).documentBodyFields;
    const written = fields?.write(createAgentContent(card), {
      about: card.about,
      skills: card.skills,
    });
    expect(written).toBe(createAgentContent({ ...card, notes: "" }));
  });
});

/**
 * An update that replaces an agent's document, as chat does to change its
 * notes, is held to the card: the fields it would change of those the brain
 * owns are named, and an update that names any is refused.
 */
describe("a replacement of an agent's document", () => {
  async function changed(next: string): Promise<string[]> {
    const adapter = await agentAdapter();
    return changedBrainOwnedFields({
      frontmatterSchema: adapter.frontmatterSchema,
      bodyFields: bodyFieldsOfAdapter(adapter, "agent"),
      stored: createAgentContent(card),
      next,
    });
  }

  it("changes a field the brain owns when it rewrites the about", async () => {
    expect(
      await changed(
        createAgentContent({ ...card, about: "Says whatever I like." }),
      ),
    ).toEqual(["about"]);
  });

  it("changes fields the brain owns when it rewrites the card", async () => {
    expect(
      await changed(
        createAgentContent({
          ...card,
          name: "Someone Else",
          url: "https://elsewhere.example",
          skills: [],
        }),
      ),
    ).toEqual(["name", "url", "skills"]);
  });

  it("changes none when it rewrites only the notes", async () => {
    expect(
      await changed(
        createAgentContent({
          ...card,
          notes: "Introduced me to the harbor board.",
        }),
      ),
    ).toEqual([]);
  });

  it("changes none when it sets the owner's own header fields", async () => {
    expect(
      await changed(
        createAgentContent({ ...card, status: "archived", shownAs: "Mira" }),
      ),
    ).toEqual([]);
  });
});

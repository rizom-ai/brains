import type { EntityContentForm } from "@brains/contracts";
import {
  defineEntity,
  z,
  type EntityCreateContext,
  type EntityCreateResolution,
  type EntityCreateRouting,
} from "@brains/sdk/entities";
import {
  slugify,
  type paperstageMetadataSchema,
} from "@brains/paperstage-format";
import { deckToPaperstage } from "./deck-to-paperstage";
import { paperstageMarkdown } from "./paperstage-markdown";

/**
 * The deck type as a paperstage reads it: by id, for its title and slides. The
 * type is the decks package's; a paperstage reads it by this shape and never
 * installs it.
 */
const deckShape = defineEntity({
  type: "deck",
  purpose: "A slide deck a paperstage can be made from.",
  metadata: z.looseObject({}),
});

type Resolution = EntityCreateResolution<typeof paperstageMetadataSchema>;

/**
 * Written text as its writer hands it: a body is text throughout, whatever
 * it opens with; a whole document states its fields in its frontmatter,
 * read as plain `key: value` lines.
 */
function splitDocument(
  text: string,
  form: EntityContentForm,
): {
  frontmatter: Record<string, string>;
  body: string;
} {
  if (form === "body") return { frontmatter: {}, body: text };
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match?.[1]) return { frontmatter: {}, body: text };
  const frontmatter: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (kv?.[1] && kv[2] !== undefined)
      frontmatter[kv[1]] = kv[2].replace(/^["']|["']$/g, "").trim();
  }
  return { frontmatter, body: text.slice(match[0].length) };
}

function paperstageFrom(
  body: string,
  frontmatter: Record<string, unknown>,
): Resolution {
  const decoded = paperstageMarkdown.decode({
    content: body.trim(),
    frontmatter,
  });
  // The codec always names a title and a slug; a stated status stays.
  const title = decoded.metadata.title ?? "Untitled";
  const slug = decoded.metadata.slug ?? slugify(title);
  return {
    create: {
      id: slug,
      content: `${decoded.content}\n`,
      metadata: {
        ...decoded.metadata,
        status: decoded.metadata.status ?? "draft",
        title,
        slug,
      },
    },
  };
}

/** A deck's record as a paperstage: its slides converted, its title and occasion kept. */
export function paperstageFromDeck(
  deck: {
    readonly content: string;
    readonly metadata: Readonly<Record<string, unknown>>;
  },
  title?: string,
): Resolution {
  const meta = deck.metadata;
  const text = (key: string): string | undefined =>
    typeof meta[key] === "string" ? meta[key] : undefined;
  const named = title ?? text("title");
  // A deck read as its type reads it: its content is its slides.
  const body = deck.content;
  const description = text("description");
  const event = text("event");
  const author = text("author");
  return paperstageFrom(deckToPaperstage(body, named), {
    ...(named !== undefined && { title: named }),
    ...(description !== undefined && { description }),
    ...(event !== undefined && { event }),
    ...(author !== undefined && { author }),
  });
}

/** The deck a create names as its source, if it names one. */
async function fromDeck(
  context: EntityCreateContext,
): Promise<Resolution | undefined> {
  const { input } = context;
  if (input.sourceEntityType !== "deck" || !input.sourceEntityId)
    return undefined;
  const deck = await context.entities.get(deckShape, input.sourceEntityId);
  if (!deck)
    return {
      refuse: `No deck "${input.sourceEntityId}" to make a paperstage from.`,
    };
  return paperstageFromDeck(deck, input.title);
}

/** Written text: an outline as it stands, or a deck's slides, which it converts. */
export function paperstageFromText(
  text: string,
  title: string | undefined,
  form: EntityContentForm,
): Resolution {
  const { frontmatter, body } = splitDocument(text, form);
  const isDeck = /^---\s*$/m.test(body) && !/^##\s/m.test(body);
  const outline = isDeck
    ? deckToPaperstage(body, title ?? frontmatter["title"])
    : body;
  return paperstageFrom(outline, {
    ...frontmatter,
    ...(title !== undefined && { title }),
  });
}

/**
 * How \`system_create\` makes a paperstage: from a deck it names as its source,
 * converting its slides; from written text, kept as written (a deck's
 * slides in it are converted); a prompt goes on to generation.
 */
export const paperstageCreate: EntityCreateRouting<
  typeof paperstageMetadataSchema
> = {
  fromContent: {
    check: async (context) => {
      const resolution =
        (await fromDeck(context)) ??
        paperstageFromText(
          context.input.content ?? "",
          context.input.title,
          context.input.contentForm ?? "body",
        );
      if ("refuse" in resolution)
        return { kind: "error", error: resolution.refuse };
      return "create" in resolution
        ? { kind: "ready", title: resolution.create.metadata.title }
        : { kind: "ready" };
    },
    resolve: async (context) =>
      (await fromDeck(context)) ??
      paperstageFromText(
        context.input.content ?? "",
        context.input.title,
        context.input.contentForm ?? "body",
      ),
  },
  fromPrompt: {
    resolve: async (context) => {
      const converted = await fromDeck(context);
      if (converted) return converted;
      // Anything else is written by the generation, from the entries it names.
      const { prompt, title, sourceEntityType, sourceEntityIds } =
        context.input;
      return {
        delegate: {
          job: "generation",
          input: {
            ...(prompt !== undefined && { prompt }),
            ...(title !== undefined && { title }),
            ...(sourceEntityType !== undefined && { sourceEntityType }),
            ...(sourceEntityIds !== undefined && { sourceEntityIds }),
          },
        },
      };
    },
  },
};

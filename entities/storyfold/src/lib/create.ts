import {
  defineEntity,
  z,
  type EntityCreateContext,
  type EntityCreateResolution,
  type EntityCreateRouting,
} from "@brains/sdk/entities";
import {
  slugify,
  type storyfoldMetadataSchema,
} from "@brains/storyfold-format";
import { deckToStoryfold } from "./deck-to-storyfold";
import { storyfoldMarkdown } from "./storyfold-markdown";

/**
 * The deck type as a storyfold reads it: by id, for its title and slides. The
 * type is the decks package's; a storyfold reads it by this shape and never
 * installs it.
 */
const deckShape = defineEntity({
  type: "deck",
  purpose: "A slide deck a storyfold can be made from.",
  metadata: z.looseObject({}),
});

type Resolution = EntityCreateResolution<typeof storyfoldMetadataSchema>;

/** A document's frontmatter, read as plain `key: value` lines, and its body. */
function splitDocument(text: string): {
  frontmatter: Record<string, string>;
  body: string;
} {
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

function storyfoldFrom(
  body: string,
  frontmatter: Record<string, unknown>,
): Resolution {
  const decoded = storyfoldMarkdown.decode({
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

/** A deck's record as a storyfold: its slides converted, its title and occasion kept. */
export function storyfoldFromDeck(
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
  const { body } = splitDocument(deck.content);
  const description = text("description");
  const event = text("event");
  const author = text("author");
  return storyfoldFrom(deckToStoryfold(body, named), {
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
      refuse: `No deck "${input.sourceEntityId}" to make a storyfold from.`,
    };
  return storyfoldFromDeck(deck, input.title);
}

/** Written text: an outline as it stands, or a deck's slides, which it converts. */
export function storyfoldFromText(
  text: string,
  title: string | undefined,
): Resolution {
  const { frontmatter, body } = splitDocument(text);
  const isDeck = /^---\s*$/m.test(body) && !/^##\s/m.test(body);
  const outline = isDeck
    ? deckToStoryfold(body, title ?? frontmatter["title"])
    : body;
  return storyfoldFrom(outline, {
    ...frontmatter,
    ...(title !== undefined && { title }),
  });
}

/**
 * How \`system_create\` makes a storyfold: from a deck it names as its source,
 * converting its slides; from written text, kept as written (a deck's
 * slides in it are converted); a prompt goes on to generation.
 */
export const storyfoldCreate: EntityCreateRouting<
  typeof storyfoldMetadataSchema
> = {
  fromContent: {
    check: async (context) => {
      const resolution =
        (await fromDeck(context)) ??
        storyfoldFromText(context.input.content ?? "", context.input.title);
      if ("refuse" in resolution)
        return { kind: "error", error: resolution.refuse };
      return "create" in resolution
        ? { kind: "ready", title: resolution.create.metadata.title }
        : { kind: "ready" };
    },
    resolve: async (context) =>
      (await fromDeck(context)) ??
      storyfoldFromText(context.input.content ?? "", context.input.title),
  },
  fromPrompt: {
    resolve: async (context) => {
      const converted = await fromDeck(context);
      if (converted) return converted;
      // Anything else is written by the generation.
      const { prompt, title } = context.input;
      return {
        delegate: {
          job: "generation",
          input: {
            ...(prompt !== undefined && { prompt }),
            ...(title !== undefined && { title }),
          },
        },
      };
    },
  },
};

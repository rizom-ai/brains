import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { findWikiLinks } from "./wiki-link";

const processor = remark().use(remarkGfm);

type Tree = ReturnType<typeof processor.parse>;
type Node = Tree | Tree["children"][number];

/** What an address in a body belongs to: a link to an entry, `[[…]]`, a link, or a picture. */
export type MarkdownAddressKind = "entry" | "link" | "picture";

interface Edit {
  from: number;
  to: number;
  text: string;
}

/**
 * A body with every address in it asked for anew, for a reader who has it
 * outside the site: in mail. A link that gets none keeps its words, a picture
 * its description. What keeps its address, and all other text, stays as
 * written; so do code and raw HTML.
 */
export async function readdressMarkdown(
  markdown: string,
  addressOf: (
    address: string,
    kind: MarkdownAddressKind,
  ) => Promise<string | undefined>,
): Promise<string> {
  const linked = edited(
    markdown,
    await Promise.all(
      findWikiLinks(markdown).map(async ({ from, to, target, words }) => {
        const label = literal(words ?? target);
        const address = await addressOf(target, "entry");
        return {
          from,
          to,
          text: address ? `[${label}](<${address}>)` : label,
        };
      }),
    ),
  );
  const nodes = withDescendants(processor.parse(linked));
  const definitions = definitionsIn(nodes);
  const edits = nodes.map(async (node): Promise<Edit[]> => {
    const from = node.position?.start.offset;
    const to = node.position?.end.offset;
    if (from === undefined || to === undefined) return [];
    if (node.type === "link" || node.type === "linkReference") {
      const { url, title } = sourceOf(node, definitions);
      // An address that is its own words names its page in full already.
      if (url === undefined || linked[from] !== "[") return [];
      const next = await addressOf(url, "link");
      if (next === url) return [];
      const end = node.children.at(-1)?.position?.end.offset ?? from + 1;
      return next === undefined
        ? [
            { from, to: from + 1, text: "" },
            { from: end, to, text: "" },
          ]
        : [{ from: end, to, text: `](<${next}>${titled(title)})` }];
    }
    if (node.type === "image" || node.type === "imageReference") {
      const { url, title } = sourceOf(node, definitions);
      if (url === undefined) return [];
      const next = await addressOf(url, "picture");
      if (next === url) return [];
      const words = literal(node.alt ?? "");
      return [
        {
          from,
          to,
          text: next ? `![${words}](<${next}>${titled(title)})` : words,
        },
      ];
    }
    return [];
  });
  return edited(linked, (await Promise.all(edits)).flat());
}

/**
 * A body as a plain-text mail shows it: its blocks apart, without marks, and
 * each link followed by where it leads.
 */
export function markdownToText(markdown: string): string {
  const tree = processor.parse(markdown);
  const definitions = definitionsIn(withDescendants(tree));
  const inline = (nodes: readonly Node[]): string => nodes.map(text).join("");
  const blocks = (nodes: readonly Node[], between = "\n\n"): string =>
    nodes.map(text).filter(Boolean).join(between);
  function text(node: Node): string {
    switch (node.type) {
      case "text":
      case "inlineCode":
      case "code":
        return node.value;
      case "break":
        return "\n";
      case "thematicBreak":
        return "---";
      case "image":
      case "imageReference":
        return node.alt ?? "";
      case "link":
      case "linkReference": {
        const words = inline(node.children);
        const { url } = sourceOf(node, definitions);
        return url === undefined || url.replace(/^mailto:/, "") === words
          ? words
          : `${words} (${url})`;
      }
      case "blockquote":
        return blocks(node.children).replace(/^/gm, "> ");
      case "list":
        return node.children
          .map((item, index) => {
            const mark = node.ordered ? `${(node.start ?? 1) + index}. ` : "- ";
            return (
              mark +
              blocks(item.children, "\n").replaceAll(
                "\n",
                `\n${" ".repeat(mark.length)}`,
              )
            );
          })
          .join("\n");
      case "table":
        return node.children.map(text).join("\n");
      case "tableRow":
        return node.children.map(text).join(" | ");
      case "root":
      case "listItem":
      case "footnoteDefinition":
        return blocks(node.children);
      case "paragraph":
      case "heading":
      case "emphasis":
      case "strong":
      case "delete":
      case "tableCell":
        return inline(node.children);
      default:
        // A definition is where its links lead; raw HTML has no words of its own.
        return "";
    }
  }
  return text(tree);
}

function withDescendants(node: Node): Node[] {
  return [
    node,
    ...("children" in node ? node.children.flatMap(withDescendants) : []),
  ];
}

type Definition = Extract<Node, { type: "definition" }>;

/** The first definition of a name is the one that counts. */
function definitionsIn(nodes: readonly Node[]): Map<string, Definition> {
  return new Map(
    nodes
      .filter((node): node is Definition => node.type === "definition")
      .reverse()
      .map((node) => [node.identifier, node]),
  );
}

function sourceOf(
  node: Extract<
    Node,
    { type: "link" | "linkReference" | "image" | "imageReference" }
  >,
  definitions: ReadonlyMap<string, Definition>,
): { url?: string | undefined; title?: string | null | undefined } {
  return "url" in node ? node : (definitions.get(node.identifier) ?? {});
}

/** Applied from the end, so the places of the others hold. */
function edited(markdown: string, edits: readonly Edit[]): string {
  return [...edits]
    .sort((left, right) => right.from - left.from)
    .reduce(
      (text, edit) =>
        text.slice(0, edit.from) + edit.text + text.slice(edit.to),
      markdown,
    );
}

/** Text that reads as itself, whatever marks it holds. */
function literal(text: string): string {
  return text.replace(/[\\`*_[\]<>~&]/g, String.raw`\$&`);
}

function titled(title: string | null | undefined): string {
  return title ? ` "${title.replace(/["\\]/g, String.raw`\$&`)}"` : "";
}

import { parseEntryAddress } from "@brains/utils/entry-address";
import { isRecord } from "@brains/utils/is-record";
import { sourceHref, type CitedSource } from "./chat-mentions";

function httpsOrigin(value: string | undefined): string | undefined {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password
    ? url.origin
    : undefined;
}

interface Target {
  href: string | undefined;
  label: string;
}

/** Streamdown caches processors by plugin name and JSON options. A closure
 * would reuse another answer's destinations. Pass only the necessary link
 * data, never entire source cards with excerpts or provenance. */
export function citationTargets(
  sources: readonly CitedSource[],
  basePath: string,
): Record<string, Target | null> {
  const matches = new Map<string, Target | null>();
  for (const source of sources) {
    // Match only exact shorthand for this record, not arbitrary card IDs,
    // paths, queries or other Markdown links.
    const id = source.entityId;
    if (!source.entityType || !id || !/^[\w-]+$/.test(id)) continue;
    const aliases = [id, `#${id}`];
    if (/^[\w-]+$/.test(source.entityType)) {
      aliases.push(`entityType:${source.entityType},id:${id}`);
    }
    const remote = source.brain ?? source.address;
    let href = sourceHref(source, basePath);
    if (remote) {
      const peer = source.address && parseEntryAddress(source.address)?.brain;
      const origin = httpsOrigin(
        peer ? `https://${peer}` : (source.brain?.url ?? source.url),
      );
      // The model sometimes prints the peer domain followed by the slug.
      // Do not invent an entry route or redirect that URL to another host.
      if (origin) aliases.push(`${origin}/${id}`);
      if (!origin || httpsOrigin(href) !== origin) href = undefined;
    }
    const target = {
      href,
      label: remote && href ? href : (source.title ?? source.id),
    };
    for (const alias of aliases) {
      matches.set(alias, matches.has(alias) ? null : target);
    }
  }
  return Object.fromEntries(matches);
}

/** Resolve Markdown link nodes before sanitization, not code samples, images
 * or the stored answer. Keep a visible URL consistent with its destination. */
export function chatSourceLinks(
  matches: ReturnType<typeof citationTargets>,
): (tree: unknown) => void {
  function visit(node: unknown): void {
    if (!isRecord(node)) return;
    const children = node["children"];
    if (!Array.isArray(children)) return;
    const url = node["url"];
    if (node["type"] !== "link" || typeof url !== "string") {
      children.forEach(visit);
      return;
    }
    const target = Object.hasOwn(matches, url) && matches[url];
    if (!target) return;
    if (!target.href) {
      node["type"] = "text";
      node["value"] = target.label;
      delete node["url"];
      delete node["children"];
      return;
    }
    node["url"] = target.href;
    const [label] = children;
    if (children.length === 1 && isRecord(label) && label["value"] === url) {
      label["value"] = target.label;
    }
  }
  return visit;
}

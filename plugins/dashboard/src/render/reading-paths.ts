import { stripMarkdown } from "@brains/utils/markdown";
import type { Collection, Reading } from "./explorer-data";
import type { PublishedWork } from "./types";

export interface ReadingLink {
  title: string;
  label: string;
  href: string;
  excerpt?: string | undefined;
}

export interface ReadingPath {
  mapped?: ReadingLink[];
  further?: ReadingLink[];
  shared?: {
    word: string;
    peer: { title: string; description: string };
    local: ReadingLink;
  };
}

function excerpt(text?: string): string | undefined {
  if (!text) return undefined;
  const plain = stripMarkdown(text.slice(0, 600)).replace(/\s+/gu, " ").trim();
  return plain.length <= 170
    ? plain
    : plain.slice(0, 166).replace(/\s+\S*$/u, "") + "…";
}

export function sourceHref(value?: string | null): string | undefined {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  return !url.username &&
    !url.password &&
    (url.protocol === "https:" || url.protocol === "http:")
    ? url.href
    : undefined;
}

const ignored = new Set(
  "about across after along around based before being between build create design their these those would could should through which where there using knowledge people helps public other systems agent agents".split(
    " ",
  ),
);
function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

/** A literal overlap in the two displayed excerpts, never an inferred relationship. */
function sharedWord(
  peer: Reading,
  index: Map<string, ReadingLink[]>,
): ReadingPath["shared"] {
  let best: ReadingPath["shared"];
  let score = 0;
  for (const skill of peer.capabilities ?? []) {
    const description = excerpt(skill.description);
    if (!description) continue;
    for (const word of words(description)) {
      const matches = index.get(word);
      const local = matches?.[0];
      if (!matches || !local) continue;
      const rank = (words(local.title).includes(word) ? 3 : 1) / matches.length;
      if (rank > score) {
        best = { word, peer: { title: skill.title, description }, local };
        score = rank;
      }
    }
  }
  return best;
}

/** Join only the anonymous reading projections. Titles and map labels are not identities. */
export function readingPaths(
  collections: readonly Collection[],
  references: readonly PublishedWork[] = [],
): Map<Reading, ReadingPath> {
  const links = new Map<string, ReadingLink>();
  const index = new Map<string, ReadingLink[]>();
  const paths = new Map<Reading, ReadingPath>();
  for (const { id, items } of collections) {
    if (id === "peers" || id === "topics") continue;
    items.forEach((item, i) => {
      if (item.work && !sourceHref(item.work.url)) return;
      const link: ReadingLink = {
        title: item.title,
        href: `#${id}-${i}`,
        label: item.work
          ? (item.description ?? item.work.type)
          : id === "questions"
            ? "Published answer"
            : "Skill",
        excerpt: excerpt(item.work ? item.work.excerpt : item.description),
      };
      const key =
        item.work?.id ?? `${id === "questions" ? "faq" : "skill"}:${item.id}`;
      links.set(key, link);
      for (const word of new Set(words(link.excerpt ?? ""))) {
        if (word.length < 5 || word.length > 32 || ignored.has(word)) continue;
        const matches = index.get(word) ?? [];
        matches.push(link);
        index.set(word, matches);
      }
    });
  }
  const local = [...links.values()];
  for (const ref of references) {
    const href = sourceHref(ref.url);
    if (href)
      links.set(ref.id, {
        title: ref.title,
        label: ref.type,
        excerpt: excerpt(ref.excerpt),
        href,
      });
  }
  for (const { id, items } of collections) {
    if (id === "topics")
      for (const topic of items) {
        const mapped = [...new Set(topic.memberIds)].flatMap(
          (key) => links.get(key) ?? [],
        );
        // A phrase in another reading is not proof that it belongs on this map.
        const phrase = words(topic.title).join(" ");
        const further =
          phrase.length < 4 || mapped.length >= 3
            ? []
            : local
                .filter(
                  (link) =>
                    !mapped.includes(link) &&
                    [link.title, link.excerpt].some(
                      (text) =>
                        text &&
                        ` ${words(text).join(" ")} `.includes(` ${phrase} `),
                    ),
                )
                .slice(0, 3 - mapped.length);
        paths.set(topic, { mapped, further });
      }
    if (id === "peers")
      for (const peer of items) {
        const shared = sharedWord(peer, index);
        if (shared) paths.set(peer, { shared });
      }
  }
  return paths;
}

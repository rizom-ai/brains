import type { PublishedQuestion } from "@brains/contracts";
import type {
  DashboardChoice,
  DashboardFeatureKind,
} from "@brains/contracts/dashboard-appearance";
import { sortTerritories } from "./knowledge-map";
import {
  findCartesianMap,
  findRadialMap,
  findRenderableWidget,
  findSkills,
  widgetPanelBlocks,
  type CartesianMapBlock,
  type RadialMapBlock,
} from "./public-card-data";
import type { DashboardRenderInput, PublishedWork } from "./types";

type Data = Pick<
  DashboardRenderInput,
  "widgets" | "questions" | "works" | "artwork"
>;
export interface Reading {
  id: string;
  title: string;
  description?: string | undefined;
  zone?: string;
  memberIds?: readonly string[];
  home?: string | undefined;
  capabilities?: { title: string; description: string }[];
  tags?: readonly string[] | undefined;
  examples?: readonly string[] | undefined;
  sources?: PublishedQuestion["sources"];
  work?: PublishedWork;
}
export interface Collection {
  id: DashboardFeatureKind;
  label: string;
  items: readonly Reading[];
}

/** Map membership is by entity key, never similarity. Keep unmapped topics. */
function topicReadings(
  input: Data,
  map: CartesianMapBlock | undefined,
): Reading[] {
  const widget = findRenderableWidget(input.widgets, "topics", "topics");
  const listed =
    widget && widgetPanelBlocks(widget).find((block) => block.type === "list");
  const topics = new Map(
    (listed?.items ?? []).map((item) => [`topic:${item.id}`, item]),
  );
  const points = new Map(map?.points.map((point) => [point.id, point.zoneId]));
  const ranked = sortTerritories(map?.zones ?? []).map((zone) => {
    const item = topics.get(zone.id);
    topics.delete(zone.id);
    return {
      id: zone.id,
      title: item?.title ?? zone.label,
      description: item?.description,
      zone: zone.id,
      memberIds: zone.memberIds.filter(
        (id) =>
          points.has(id) && (!points.get(id) || points.get(id) === zone.id),
      ),
    };
  });
  return [
    ...ranked,
    ...Array.from(topics, ([id, item]) => ({
      id,
      title: item.title,
      description: item.description,
    })),
  ];
}

function peers(input: Data, network: RadialMapBlock | undefined): Reading[] {
  const widget = findRenderableWidget(
    input.widgets,
    "agent-discovery",
    "agent-network",
  );
  const blocks = widget ? widgetPanelBlocks(widget) : [];
  const list = blocks.find(
    (block) => block.type === "list" && block.id === "agents",
  );
  const skills = blocks.find(
    (block) => block.type === "list" && block.id === "network-skills",
  );
  const listed = new Set<string>();
  const records = new Map<string, Reading>();
  if (list?.type === "list") {
    for (const row of list.items) {
      listed.add(row.id);
      if (row.badges?.some((badge) => badge.label === "approved"))
        records.set(row.id, {
          id: row.id,
          title: row.title,
          description: row.description,
          tags: row.tags,
          home: row.link?.kind === "external" ? row.link.href : undefined,
        });
    }
  }
  // The agent widget keys advertised skills by peer id and ordinal, not display name.
  if (skills?.type === "list") {
    for (const row of skills.items) {
      if (
        !row.description ||
        !/:\d+$/.test(row.id) ||
        row.id.startsWith("brain:")
      )
        continue;
      const peer = records.get(row.id.slice(0, row.id.lastIndexOf(":")));
      if (peer)
        (peer.capabilities ??= []).push({
          title: row.title,
          description: row.description,
        });
    }
  }
  for (const point of network?.points ?? []) {
    if (
      point.kind === "sighting" ||
      point.status !== "approved" ||
      listed.has(point.id)
    )
      continue;
    records.set(point.id, {
      id: point.id,
      title: point.label,
      tags: point.tags,
    });
  }
  const rows = [...records.values()];
  const names = new Set<string>(),
    duplicates = new Set<string>();
  for (const { title } of rows) {
    if (names.has(title)) duplicates.add(title);
    names.add(title);
  }
  return rows.map((row) =>
    duplicates.has(row.title)
      ? { ...row, title: `${row.title} · ${row.id}` }
      : row,
  );
}

export function publicCollections(
  input: Data,
  map: CartesianMapBlock | undefined = findCartesianMap(input.widgets),
  network: RadialMapBlock | undefined = findRadialMap(input.widgets),
): Collection[] {
  const skills = findSkills(input.widgets).map(
    ({ id, title, description, tags, metadata }) => ({
      id,
      title,
      description,
      tags,
      examples: metadata,
    }),
  );
  const collections: Collection[] = [
    { id: "topics", label: "Topics", items: topicReadings(input, map) },
    { id: "skills", label: "Skills", items: skills },
    { id: "peers", label: "Connected Brains", items: peers(input, network) },
    {
      id: "questions",
      label: "Published answers",
      items: (input.questions ?? []).map(
        ({ id, question, answer, sources }) => ({
          id,
          title: question,
          description: answer,
          sources,
        }),
      ),
    },
    {
      id: "works",
      label: "Works",
      items: (input.works ?? []).map((work) => ({
        id: work.id,
        title: work.title,
        work,
        description: [work.type, work.year].filter(Boolean).join(" · "),
      })),
    },
  ];
  return collections.filter((group) => group.items.length);
}

export function portraitChoices(data: Data): DashboardChoice[] {
  return publicCollections(data).flatMap((group) =>
    group.items.map(({ id, title }) => ({ kind: group.id, id, title })),
  );
}

/** Keep indexes stable when the owner changes a feature. A withdrawn ID can't select anything. */
export function portraitPicks(
  input: Data,
  collections: Collection[],
): Partial<Record<DashboardFeatureKind, Reading & { href: string }>> {
  const picks: Partial<
    Record<DashboardFeatureKind, Reading & { href: string }>
  > = {};
  // A link in a published answer is evidence for a starting point, not an endorsement.
  const links = new Set(
    input.questions?.flatMap(({ answer, sources }) => [
      ...sources.map((source) => source.url),
      ...Array.from(
        answer.matchAll(/\]\((https?:\/\/[^\s)]+)\)/gu),
        (match) => match[1],
      ),
    ]),
  );
  const works = collections.find((group) => group.id === "works")?.items;
  const work =
    works?.find((item) => item.id === input.artwork?.featured?.works) ??
    works?.find((item) => item.work && links.has(item.work.url)) ??
    works?.[0];
  const format = work?.work?.type.toLowerCase();
  for (const { id, items } of collections) {
    const chosen = items.find(
      (item) => item.id === input.artwork?.featured?.[id],
    );
    const pick =
      chosen ??
      (id === "works" ? work : undefined) ??
      (id === "skills" && format
        ? items.find((item) =>
            item.examples?.[0]
              ?.toLowerCase()
              .split(/[^\p{L}]+/u)
              .includes(format),
          )
        : undefined) ??
      (id === "skills"
        ? items.find((item) => item.examples?.length)
        : undefined) ??
      items[0];
    if (pick) picks[id] = { ...pick, href: `#${id}-${items.indexOf(pick)}` };
  }
  return picks;
}

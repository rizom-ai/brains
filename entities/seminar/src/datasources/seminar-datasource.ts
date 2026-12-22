import type { StoredSource } from "@brains/content-formatters";
import {
  defineDataSource,
  type EntityDataSourceDefinition,
  type EntityDefinition,
  type EntityOf,
} from "@brains/sdk/entities";
import { z } from "@brains/utils/zod";
import { readSeminar, type SeminarParts } from "../lib/seminar-body";
import {
  CHAIR,
  seminarFrontmatterSchema,
  seminarRoundSchema,
  type seminarMetadataSchema,
} from "../schemas/seminar";

type SeminarDefinition = EntityDefinition<
  "seminar",
  typeof seminarMetadataSchema
>;

/*
 * A seminar as its pages read it. Page data is plain JSON, so what a stored
 * turn leaves out is stated here: null for what it does not have, and an
 * empty list for whom it addresses or what it cites.
 */

type PageSourceSchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  url: z.ZodNullable<z.ZodString>;
}>;

/** A source as a page links it: its title, and its address when it has one. */
export const seminarPageSourceSchema: PageSourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string().nullable(),
});

type PageTurnSchema = z.ZodObject<{
  round: typeof seminarRoundSchema;
  speaker: z.ZodString;
  name: z.ZodString;
  chair: z.ZodBoolean;
  to: z.ZodArray<z.ZodString>;
  text: z.ZodNullable<z.ZodString>;
  failed: z.ZodNullable<z.ZodString>;
  sources: z.ZodArray<PageSourceSchema>;
}>;

/** A turn as a page shows it: what was said, or why nothing was. */
export const seminarPageTurnSchema: PageTurnSchema = z.object({
  round: seminarRoundSchema,
  speaker: z.string(),
  name: z.string(),
  /** Whether the chair took the turn, not a peer. */
  chair: z.boolean(),
  to: z.array(z.string()),
  text: z.string().nullable(),
  failed: z.string().nullable(),
  sources: z.array(seminarPageSourceSchema),
});

export type SeminarPageTurn = z.output<typeof seminarPageTurnSchema>;

type PageClosingSchema = z.ZodObject<{
  text: z.ZodString;
  sources: z.ZodArray<PageSourceSchema>;
}>;

type SeminarPageSchema = z.ZodObject<
  {
    id: z.ZodString;
    speakers: z.ZodArray<
      z.ZodObject<{ agent: z.ZodString; name: z.ZodString }>
    >;
    stands: z.ZodNullable<z.ZodString>;
    turns: z.ZodArray<PageTurnSchema>;
    closing: z.ZodNullable<PageClosingSchema>;
  } & (typeof seminarFrontmatterSchema)["shape"]
>;

/**
 * A seminar as its pages read it: its fields, the peers it was held with,
 * every turn in the order taken, and where they meet.
 */
export const seminarPageSchema: SeminarPageSchema = z.object({
  id: z.string(),
  ...seminarFrontmatterSchema.shape,
  /** The peers the question was put to, as the brain names and orders them. */
  speakers: z.array(z.object({ agent: z.string(), name: z.string() })),
  /** The peer whose opening stood, by name; none where no exchange followed. */
  stands: z.string().nullable(),
  turns: z.array(seminarPageTurnSchema),
  closing: z
    .object({ text: z.string(), sources: z.array(seminarPageSourceSchema) })
    .nullable(),
});

export type SeminarPage = z.output<typeof seminarPageSchema>;

/** The list page: the seminars, newest first, under the brain's claim. */
export const seminarListPageSchema: z.ZodObject<{
  seminars: z.ZodArray<SeminarPageSchema>;
  claim: z.ZodNullable<z.ZodString>;
}> = z.object({
  seminars: z.array(seminarPageSchema),
  claim: z.string().nullable(),
});

export type SeminarListPage = z.output<typeof seminarListPageSchema>;

/** One seminar's page, with the seminars held after and before it. */
export const seminarDetailPageSchema: z.ZodObject<{
  seminar: SeminarPageSchema;
  prevSeminar: z.ZodNullable<SeminarPageSchema>;
  nextSeminar: z.ZodNullable<SeminarPageSchema>;
}> = z.object({
  seminar: seminarPageSchema,
  prevSeminar: seminarPageSchema.nullable(),
  nextSeminar: seminarPageSchema.nullable(),
});

export type SeminarDetailPage = z.output<typeof seminarDetailPageSchema>;

function pageSources(
  sources: readonly StoredSource[] | undefined,
): SeminarPageTurn["sources"] {
  return (sources ?? []).map(({ id, title, url }) => ({
    id,
    title,
    url: url ?? null,
  }));
}

const ROUNDS = ["opening", "challenge", "rejoinder"] as const;

/**
 * A seminar's page: its fields, its peers by the names the seminar was held
 * with and in the order the brain gives (agent ids), who stood, every turn round by round (the chair's first,
 * then the peers' in that order), and where they meet.
 */
export function seminarPageOf(
  id: string,
  seminar: SeminarParts,
  order: readonly string[],
): SeminarPage {
  const place = (agent: string): number => {
    const index = order.indexOf(agent);
    return index === -1 ? order.length : index;
  };
  const stored = new Map(
    seminar.turns.map(({ speaker, name }) => [speaker, name]),
  );
  const shown = (agent: string): string => stored.get(agent) ?? agent;
  const ordered = seminar.turns
    .map((turn, taken) => ({ turn, taken }))
    .sort(
      (left, right) =>
        ROUNDS.indexOf(left.turn.round) - ROUNDS.indexOf(right.turn.round) ||
        Number(right.turn.speaker === CHAIR) -
          Number(left.turn.speaker === CHAIR) ||
        (left.turn.speaker === CHAIR
          ? 0
          : place(left.turn.speaker) - place(right.turn.speaker)) ||
        left.taken - right.taken,
    )
    .map(({ turn }) => turn);
  const peerTurns = ordered.filter(({ speaker }) => speaker !== CHAIR);
  // The one who stood is the one a challenge answers.
  const stood = peerTurns.find(({ round }) => round === "challenge")?.to?.[0];

  return {
    id,
    ...seminar.frontmatter,
    speakers: peerTurns
      .filter(({ round }) => round === "opening")
      .map(({ speaker }) => ({ agent: speaker, name: shown(speaker) })),
    stands: stood === undefined ? null : shown(stood),
    turns: ordered.map((turn) => ({
      round: turn.round,
      speaker: turn.speaker,
      name: turn.speaker === CHAIR ? turn.name : shown(turn.speaker),
      chair: turn.speaker === CHAIR,
      to: (turn.to ?? []).map(shown),
      text: turn.text ?? null,
      failed: turn.failed ?? null,
      sources: pageSources(turn.sources),
    })),
    closing: seminar.closing
      ? {
          text: seminar.closing.text,
          sources: pageSources(seminar.closing.sources),
        }
      : null,
  };
}

/**
 * The seminars' pages: every seminar, newest asked first, or one by its id
 * with its neighbors, served as seminar:entities, its peers in the order
 * the brain gives.
 */
export function seminarDataSource(
  seminar: SeminarDefinition,
  order: readonly string[] = [],
  // What the brain says of itself in a line, for its home page.
  claim: () => string | null = () => null,
): EntityDataSourceDefinition<SeminarDefinition, SeminarPage, SeminarListPage> {
  // An ordinary read: the seminar's body, its fields its metadata.
  const seminarPage = (entity: EntityOf<SeminarDefinition>): SeminarPage =>
    seminarPageOf(entity.id, readSeminar(entity, "body"), order);
  return defineDataSource({
    id: "entities",
    name: "Seminar DataSource",
    description: "Fetches seminars and their turns for reading",
    entity: seminar,
    defaultSort: [{ field: "asked", direction: "desc" }],
    defaultLimit: 1000,
    lookupField: "id",
    enableNavigation: true,
    transform: seminarPage,
    list: (items): SeminarListPage => ({
      seminars: [...items],
      claim: claim(),
    }),
    detail: ({ item, navigation }): SeminarDetailPage => ({
      seminar: item,
      prevSeminar: navigation?.prev ?? null,
      nextSeminar: navigation?.next ?? null,
    }),
  });
}

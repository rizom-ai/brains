import {
  formatVoiceGuidance,
  isVisibleWithinScope,
  styleGuideFromRecord,
} from "@brains/contracts";
import {
  defineProjectionRule,
  z,
  type ProjectionRule,
  type ProjectionWriteIntent,
} from "@brains/sdk/entities";
import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import {
  generateMarkdown,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import { generateIdFromText } from "@brains/utils/string-utils";
import {
  createSeriesBodyFormatter,
  seriesBodyText,
  seriesTextHash,
} from "../schemas/series";
import { getSeriesName } from "./series-metadata";

const seriesMemberSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  excerpt: z.string().nullable(),
  seriesName: z.string(),
});

const existingSeriesSchema = z.object({
  id: z.string(),
  content: z.string(),
  /** The version read, which a write or a delete of it names. */
  contentHash: z.string(),
  title: z.string(),
  slug: z.string(),
  visibility: z.enum(["public", "shared", "restricted"]),
  created: z.string(),
  /** Whose writing it holds. The brain's, once edited, is a person's. */
  writtenBy: z.enum(["nobody", "brain", "person"]),
});

type ExistingSeries = z.output<typeof existingSeriesSchema>;

const seriesProjectionInputSchema = z.object({
  members: z.array(seriesMemberSchema),
  existingSeries: z.array(existingSeriesSchema),
  /**
   * The series the posts changed since the last run are in now, named only
   * when a series has lost its last post: where that post may have gone.
   */
  joinedSeries: z.array(z.string()),
  voiceGuidance: z.string(),
});

type SeriesProjectionInput = z.output<typeof seriesProjectionInputSchema>;

function memberInput(entity: {
  readonly id: string;
  readonly metadata: unknown;
}): z.output<typeof seriesMemberSchema> | null {
  const seriesName = getSeriesName(entity);
  if (!seriesName) return null;
  const metadata = z
    .object({ title: z.string().optional(), excerpt: z.string().optional() })
    .parse(entity.metadata);
  return {
    id: entity.id,
    seriesName,
    title: metadata.title ?? null,
    excerpt: metadata.excerpt ?? null,
  };
}

/** What a stored series keeps in its frontmatter beside its name. */
const seriesKeepsSchema = z.object({
  coverImageId: z.string().optional().catch(undefined),
  generatedDescriptionHash: z.string().optional().catch(undefined),
});

type SeriesKeeps = z.output<typeof seriesKeepsSchema>;

function seriesKeeps(series: { content: string } | undefined): SeriesKeeps {
  return series
    ? seriesKeepsSchema.parse(readMarkdownFrontmatter(series.content).data)
    : {};
}

/**
 * Whose writing a stored series holds: one with any is kept as written, and
 * only one without is described.
 */
function seriesWriter(series: {
  content: string;
}): ExistingSeries["writtenBy"] {
  const body = readMarkdownFrontmatter(series.content).content;
  if (seriesBodyText(body).length === 0) return "nobody";
  return seriesKeeps(series).generatedDescriptionHash === seriesTextHash(body)
    ? "brain"
    : "person";
}

/** A series' name is taken, and its text somebody's, whoever may read it. */
const everySeries = internalFullScope(
  "the series rule leaves a series made private as it is",
);

/**
 * The private series the rule may still move or remove once no public entry
 * names them. One that an entry of any audience names is in use, and one the
 * brain never described was made by hand: the rule leaves both alone.
 */
async function abandonedSeries(
  unnamed: readonly ExistingSeries[],
  entityTypes: readonly string[],
  entities: Parameters<ProjectionRule["selectInput"]>[1]["entities"],
): Promise<ReadonlySet<string>> {
  const described = unnamed.filter(
    (series) => seriesKeeps(series).generatedDescriptionHash !== undefined,
  );
  if (described.length === 0) return new Set();
  const everyEntry = await Promise.all(
    entityTypes.map(async (entityType) =>
      entities.listEntities({
        entityType,
        options: { filter: { visibilityScope: everySeries } },
      }),
    ),
  );
  const named = new Set(
    everyEntry.flat().flatMap((entity) => {
      const name = getSeriesName(entity);
      return name ? [generateIdFromText(name)] : [];
    }),
  );
  return new Set(described.map(({ id }) => id).filter((id) => !named.has(id)));
}

async function selectSeriesInput(
  trigger: Parameters<ProjectionRule["selectInput"]>[0],
  context: Parameters<ProjectionRule["selectInput"]>[1],
): Promise<SeriesProjectionInput> {
  const entityTypes = context.entities
    .getEntityTypes()
    .filter((entityType) => entityType !== "series")
    .sort();
  const entities = (
    await Promise.all(
      entityTypes.map(async (entityType) =>
        context.entities.listEntities({
          entityType,
        }),
      ),
    )
  ).flat();
  const members = entities
    .map(memberInput)
    .filter((member): member is NonNullable<typeof member> => member !== null)
    .sort(
      (left, right) =>
        left.seriesName.localeCompare(right.seriesName) ||
        left.id.localeCompare(right.id),
    );
  // Read as stored: a series is declared, so its read is its body alone,
  // and a described series is upserted with the document it already is.
  const storedSeries = (
    await context.entities.listEntities({
      entityType: "series",
      options: { source: true, filter: { visibilityScope: everySeries } },
    })
  )
    .map((entity) => {
      const parsedMetadata = z
        .object({ title: z.string(), slug: z.string() })
        .parse(entity.metadata);
      return {
        id: entity.id,
        content: entity.content,
        contentHash: entity.contentHash,
        title: parsedMetadata.title,
        slug: parsedMetadata.slug,
        visibility: entity.visibility,
        created: entity.created,
        writtenBy: seriesWriter(entity),
      };
    })
    .sort((left, right) => left.id.localeCompare(right.id));
  const activeIds = new Set(
    members.map(({ seriesName }) => generateIdFromText(seriesName)),
  );
  const unnamed = storedSeries.filter(
    ({ id, visibility }) => visibility !== "public" && !activeIds.has(id),
  );
  const abandoned = await abandonedSeries(
    unnamed,
    entityTypes,
    context.entities,
  );
  const existingSeries = storedSeries.filter(
    (series) => !unnamed.includes(series) || abandoned.has(series.id),
  );
  const changed = new Set(
    trigger.inputs.map(({ sourceType, sourceId }) =>
      JSON.stringify([sourceType, sourceId]),
    ),
  );
  const joinedSeries = existingSeries.every(({ id }) => activeIds.has(id))
    ? []
    : [
        ...new Set(
          entities
            .filter(({ entityType, id }) =>
              changed.has(JSON.stringify([entityType, id])),
            )
            .map((entity) => getSeriesName(entity))
            .filter((name) => name !== undefined)
            .map((name) => generateIdFromText(name)),
        ),
      ].sort();
  const styleGuideEntity = await context.entities.getEntity({
    entityType: "style-guide",
    id: "style-guide",
  });
  const voiceGuidance = styleGuideEntity
    ? // An ordinary read, in the form its type's reads hold it.
      formatVoiceGuidance(
        styleGuideFromRecord(
          styleGuideEntity,
          context.entities.getEntityReadForm("style-guide"),
        ),
      )
    : "";
  return { members, existingSeries, joinedSeries, voiceGuidance };
}

/**
 * The series a stored one was renamed to, once its last member has left: the
 * one name without a series yet, or else the one series its last members
 * joined that is newer than it and holds nothing a person wrote. It carries
 * what was written in the old before the old is deleted. More than one of
 * either cannot be paired, so none are.
 */
function renamedSeries(
  { existingSeries, joinedSeries }: SeriesProjectionInput,
  activeIds: ReadonlySet<string>,
): ReadonlyMap<string, ExistingSeries> {
  const existingById = new Map(
    existingSeries.map((series) => [series.id, series]),
  );
  const [orphan, ...otherOrphans] = existingSeries.filter(
    (series) => !activeIds.has(series.id),
  );
  if (!orphan || otherOrphans.length > 0) return new Map();
  const unstored = [...activeIds].filter((id) => !existingById.has(id));
  const begun = joinedSeries.filter((id) => {
    const series = existingById.get(id);
    return (
      series !== undefined &&
      series.writtenBy !== "person" &&
      Date.parse(series.created) > Date.parse(orphan.created)
    );
  });
  const [newId, ...otherIds] = unstored.length > 0 ? unstored : begun;
  return newId !== undefined && otherIds.length === 0
    ? new Map([[newId, orphan]])
    : new Map();
}

/** The more private of two series' visibilities, so a rename widens neither. */
function renamedVisibility(
  existing: ExistingSeries | undefined,
  renamed: ExistingSeries | undefined,
): ExistingSeries["visibility"] {
  if (!existing || !renamed) {
    return (existing ?? renamed)?.visibility ?? "public";
  }
  return isVisibleWithinScope(existing.visibility, renamed.visibility)
    ? renamed.visibility
    : existing.visibility;
}

/** A person's text before the brain's, and the series' own before the old one's. */
function describedSeries(
  existing: ExistingSeries | undefined,
  renamed: ExistingSeries | undefined,
): ExistingSeries | undefined {
  return [
    renamed?.writtenBy === "person" ? renamed : undefined,
    existing,
    renamed,
  ].find((series) => series !== undefined && series.writtenBy !== "nobody");
}

async function deriveSeries(
  descriptionTemplate: string,
  input: SeriesProjectionInput,
  context: Parameters<ProjectionRule["derive"]>[1],
  signal: AbortSignal,
): Promise<readonly ProjectionWriteIntent[]> {
  const membersById = new Map<string, typeof input.members>();
  for (const member of input.members) {
    const id = generateIdFromText(member.seriesName);
    membersById.set(id, [...(membersById.get(id) ?? []), member]);
  }

  const existingById = new Map(
    input.existingSeries.map((series) => [series.id, series]),
  );
  const activeIds = new Set(membersById.keys());
  const renamedFrom = renamedSeries(input, activeIds);
  const intents: ProjectionWriteIntent[] = [];

  const generateDescription = async (
    seriesName: string,
    members: typeof input.members,
  ): Promise<string> => {
    const memberSummaries = members.map(
      (member) => `- "${member.title ?? member.id}": ${member.excerpt ?? ""}`,
    );
    const generated = await context.ai.generate(
      {
        prompt: `Series name: ${seriesName}\n\nContent in this series:\n${memberSummaries.join("\n")}`,
        templateName: descriptionTemplate,
        representedIdentity: "none",
        ...(input.voiceGuidance && {
          styleGuide: { voice: input.voiceGuidance },
        }),
      },
      z.object({ description: z.string() }),
    );
    if (!generated.description) {
      throw new Error(
        `Failed to generate description for series: ${seriesName}`,
      );
    }
    return createSeriesBodyFormatter(seriesName).format({
      description: generated.description,
    });
  };

  for (const [id, members] of membersById) {
    if (signal.aborted) throw signal.reason;
    const renamed = renamedFrom.get(id);
    const existing = existingById.get(id);
    // Posts may spell one name in two ways: the series keeps the one it has.
    const names = members.map(({ seriesName }) => seriesName);
    const seriesName =
      names.find((name) => name === existing?.title) ?? names.at(-1) ?? id;
    const described = describedSeries(existing, renamed);
    // One made private keeps its words, and they stay out of what a run
    // leaves behind.
    if (
      existing &&
      existing.visibility !== "public" &&
      described === existing &&
      !renamed
    )
      continue;
    const description = described
      ? readMarkdownFrontmatter(described.content).content
      : await generateDescription(seriesName, members);
    const coverImageId =
      seriesKeeps(existing).coverImageId ?? seriesKeeps(renamed).coverImageId;
    const generatedDescriptionHash = described
      ? seriesKeeps(described).generatedDescriptionHash
      : seriesTextHash(description);
    const metadata = {
      title: seriesName,
      slug: id,
      ...(coverImageId !== undefined && { coverImageId }),
      ...(generatedDescriptionHash !== undefined && {
        generatedDescriptionHash,
      }),
    };

    intents.push({
      operation: "upsert",
      entity: {
        id,
        entityType: "series",
        // A series that takes over nothing keeps its document as it is.
        content:
          existing && described === existing && !renamed
            ? existing.content
            : generateMarkdown(metadata, description),
        metadata,
        visibility: renamedVisibility(existing, renamed),
      },
      ...(existing && { readContentHash: existing.contentHash }),
    });
  }

  for (const existing of input.existingSeries) {
    if (!activeIds.has(existing.id)) {
      intents.push({
        operation: "delete",
        entityType: "series",
        id: existing.id,
        readContentHash: existing.contentHash,
      });
    }
  }

  return intents;
}

/**
 * The rule that derives every series from the members of every other type,
 * describing a new or undescribed one through the description template,
 * named as the runtime registered it.
 */
export function createSeriesProjectionRule(
  descriptionTemplate: string,
): ProjectionRule {
  return defineProjectionRule({
    id: "series-projection",
    version: "1",
    sources: [{ kind: "entity", types: ["*"], excludeTypes: ["series"] }],
    targetType: "series",
    inputSchema: seriesProjectionInputSchema,
    selectInput: async (trigger, context) =>
      selectSeriesInput(trigger, context),
    derive: (input, context, signal) =>
      deriveSeries(descriptionTemplate, input, context, signal),
  });
}

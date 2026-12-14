import {
  ProjectionJsonObjectSchema,
  defineEntity,
  z,
  type EntityDefinition,
} from "@brains/sdk/entities";
import { paperstageMarkdown } from "./lib/paperstage-markdown";
import {
  FLAT_INK_SCRIPT_SRC,
  flatInkScript,
  PAPERSTAGE_SCRIPT_SRC,
  PaperstageDetail,
  paperstageMetadataSchema,
  paperstageScript,
  STAGE_FONT_SHEETS,
  USE_BEACON_SCRIPT,
  USE_BEACON_SRC,
} from "@brains/paperstage-format";
import { paperstageCreate } from "./lib/create";
import { writeOutlineEval, writeOutlineJob } from "./jobs/write-outline";
import { tidyOutlineEval, tidyOutlineJob } from "./jobs/tidy-outline";
import {
  PAPERSTAGE_GENERATION_PROMPT,
  paperstageEvals,
  paperstageGeneration,
  generatedPaperstageSchema,
} from "./lib/generation";
import { PaperstageList } from "./templates/paperstage-list";
import {
  PAPERSTAGE_OG_IMAGE_ATTACHMENT_TYPE,
  PaperstageOgCard,
  createPaperstageOgImageProvider,
  paperstageOgImageSchema,
} from "./templates/paperstage-og-image";

// The templates' own schemas prove only that their data is JSON; each
// component checks the shape it renders.
const detailSchema = z.object({
  title: z.string(),
  model: ProjectionJsonObjectSchema,
  images: z.record(z.string(), z.string()).default({}),
  stage: z.string().nullable().default(null),
  inked: z.boolean().default(false),
  paper: z.string().nullable().default(null),
  author: z.string().nullable().default(null),
  action: z
    .object({ label: z.string(), href: z.string() })
    .nullable()
    .default(null),
  id: z.string().nullable().default(null),
  entry: ProjectionJsonObjectSchema.nullable().default(null),
  embed: z
    .object({ frame: z.string(), source: z.string() })
    .nullable()
    .default(null),
  // The ways out its site names under the player's ⋯; none: its list and home.
  links: z
    .array(z.object({ label: z.string(), href: z.string() }))
    .nullable()
    .default(null),
});
const listSchema = z.object({
  paperstage: z.array(ProjectionJsonObjectSchema),
});

/** A paperstage played full screen, as its own page and as the home page. */
const FULL_SCREEN_PAGE = {
  schema: detailSchema,
  requiredPermission: "public" as const,
  layout: { component: PaperstageDetail, fullscreen: true },
  runtimeScripts: [
    { src: PAPERSTAGE_SCRIPT_SRC, defer: true },
    // Colors flat drawings for the stage they stand on.
    { src: FLAT_INK_SCRIPT_SRC, defer: true },
    // Counts a play and each save, in counts only.
    { src: USE_BEACON_SRC, defer: true },
  ],
  staticAssets: {
    [PAPERSTAGE_SCRIPT_SRC]: paperstageScript,
    [FLAT_INK_SCRIPT_SRC]: flatInkScript,
    [USE_BEACON_SRC]: USE_BEACON_SCRIPT,
    // Each stage's typefaces, from the site's own webfonts.
    ...STAGE_FONT_SHEETS,
  },
};

/**
 * A paperstage: a presentation in layers, written as a markdown outline whose
 * screens keep their place, turn over and hold detail behind them, with
 * cut-outs that move on beats. Its frontmatter is its metadata.
 */
export const paperstage: EntityDefinition<
  "paperstage",
  typeof paperstageMetadataSchema
> = defineEntity({
  type: "paperstage",
  purpose:
    "A presentation in layers: sliding screens that keep their place, turn over and open onto detail.",
  metadata: paperstageMetadataSchema,
  markdown: paperstageMarkdown,
  config: {
    weight: 1.5,
    projectionSourceRole: "primary",
    // A deleted talk leaves the content repo's history too: privacy promises it.
    deletedHistory: "purged",
  },
  coverImage: true,
  instructions:
    "A paperstage is a presentation written as a markdown outline: `##` screens, `###` detail screens behind them, and `<!-- .screen: … -->`, `<!-- .place: … -->`, `<!-- .actor: … -->` and `<!-- .remove: … -->` directives for roles, anchors, cut-outs and layers. Use it for presentations in layers; use a deck for plain slides. system_generate writes one from a prompt and the brain's notes; system_create with sourceEntityType deck converts a deck.",
  // Written while it generates, then filled by the generation.
  stub: ({ id, title }) => ({
    content: `# ${title}\n`,
    metadata: { title, slug: id, status: "draft" },
  }),
  create: paperstageCreate,
  generation: paperstageGeneration,
  evals: {
    ...paperstageEvals,
    writeOutline: writeOutlineEval,
    tidyOutline: tidyOutlineEval,
  },
  // A visitor's outline, written from what they say their talk is.
  jobs: {
    "write-outline": writeOutlineJob(),
    // A visitor's imported outline, tidied into layers.
    "tidy-outline": tidyOutlineJob(),
  },
  // Its social card, rendered from the curtain.
  attachments: [
    {
      type: PAPERSTAGE_OG_IMAGE_ATTACHMENT_TYPE,
      provider: (context) => createPaperstageOgImageProvider(context),
    },
  ],
  templates: {
    generation: {
      name: "generation",
      description:
        "Writes a paperstage's outline from a prompt and the brain's notes",
      schema: generatedPaperstageSchema,
      dataSourceId: "shell:ai-content",
      requiredPermission: "public",
      useKnowledgeContext: true,
      basePrompt: PAPERSTAGE_GENERATION_PROMPT,
    },
    "paperstage-detail": {
      name: "paperstage-detail",
      description: "A paperstage, presented full screen",
      dataSourceId: "entities",
      ...FULL_SCREEN_PAGE,
    },
    // The home page: the same full-screen paperstage, the one marked home.
    "paperstage-home": {
      name: "paperstage-home",
      description: "The paperstage marked home: true, presented full screen",
      dataSourceId: "home",
      ...FULL_SCREEN_PAGE,
    },
    "og-image": {
      name: "og-image",
      description: "A paperstage's social card",
      schema: paperstageOgImageSchema,
      requiredPermission: "public",
      layout: { formats: { image: PaperstageOgCard } },
    },
    "paperstage-list": {
      name: "paperstage-list",
      description: "The list of paperstages",
      schema: listSchema,
      dataSourceId: "entities",
      requiredPermission: "public",
      layout: { component: PaperstageList },
    },
  },
});

import {
  ProjectionJsonObjectSchema,
  defineEntity,
  z,
  type EntityDefinition,
} from "@brains/sdk/entities";
import { storyfoldMarkdown } from "./lib/storyfold-markdown";
import {
  STORYFOLD_SCRIPT_SRC,
  StoryfoldDetail,
  storyfoldMetadataSchema,
  storyfoldScript,
} from "@brains/storyfold-format";
import { storyfoldCreate } from "./lib/create";
import {
  STORYFOLD_GENERATION_PROMPT,
  storyfoldEvals,
  storyfoldGeneration,
  generatedStoryfoldSchema,
} from "./lib/generation";
import { StoryfoldList } from "./templates/storyfold-list";
import {
  STORYFOLD_OG_IMAGE_ATTACHMENT_TYPE,
  StoryfoldOgCard,
  createStoryfoldOgImageProvider,
  storyfoldOgImageSchema,
} from "./templates/storyfold-og-image";

// The templates' own schemas prove only that their data is JSON; each
// component checks the shape it renders.
const detailSchema = z.object({
  title: z.string(),
  model: ProjectionJsonObjectSchema,
  images: z.record(z.string(), z.string()).default({}),
  stage: z.string().nullable().default(null),
  backdrop: z.string().nullable().default(null),
  author: z.string().nullable().default(null),
  id: z.string().nullable().default(null),
});
const listSchema = z.object({
  storyfold: z.array(ProjectionJsonObjectSchema),
});

/**
 * A storyfold: a presentation in layers, written as a markdown outline whose
 * screens keep their place, turn over and hold detail behind them, with
 * cut-outs that move on beats. Its frontmatter is its metadata.
 */
export const storyfold: EntityDefinition<
  "storyfold",
  typeof storyfoldMetadataSchema
> = defineEntity({
  type: "storyfold",
  purpose:
    "A presentation in layers: sliding screens that keep their place, turn over and open onto detail.",
  metadata: storyfoldMetadataSchema,
  markdown: storyfoldMarkdown,
  config: { weight: 1.5, projectionSourceRole: "primary" },
  coverImage: true,
  instructions:
    "A storyfold is a presentation written as a markdown outline: `##` screens, `###` detail screens behind them, and `<!-- .screen: … -->`, `<!-- .place: … -->`, `<!-- .actor: … -->` and `<!-- .remove: … -->` directives for roles, anchors, cut-outs and layers. Use it for presentations in layers; use a deck for plain slides. system_generate writes one from a prompt and the brain's notes; system_create with sourceEntityType deck converts a deck.",
  // Written while it generates, then filled by the generation.
  stub: ({ id, title }) => ({
    content: `# ${title}\n`,
    metadata: { title, slug: id, status: "draft" },
  }),
  create: storyfoldCreate,
  generation: storyfoldGeneration,
  evals: storyfoldEvals,
  // Its social card, rendered from the curtain.
  attachments: [
    {
      type: STORYFOLD_OG_IMAGE_ATTACHMENT_TYPE,
      provider: (context) => createStoryfoldOgImageProvider(context),
    },
  ],
  templates: {
    generation: {
      name: "generation",
      description:
        "Writes a storyfold's outline from a prompt and the brain's notes",
      schema: generatedStoryfoldSchema,
      dataSourceId: "shell:ai-content",
      requiredPermission: "public",
      useKnowledgeContext: true,
      basePrompt: STORYFOLD_GENERATION_PROMPT,
    },
    "storyfold-detail": {
      name: "storyfold-detail",
      description: "A storyfold, presented full screen",
      schema: detailSchema,
      dataSourceId: "entities",
      requiredPermission: "public",
      layout: { component: StoryfoldDetail, fullscreen: true },
      runtimeScripts: [{ src: STORYFOLD_SCRIPT_SRC, defer: true }],
      staticAssets: { [STORYFOLD_SCRIPT_SRC]: storyfoldScript },
    },
    "og-image": {
      name: "og-image",
      description: "A storyfold's social card",
      schema: storyfoldOgImageSchema,
      requiredPermission: "public",
      layout: { formats: { image: StoryfoldOgCard } },
    },
    "storyfold-list": {
      name: "storyfold-list",
      description: "The list of storyfold",
      schema: listSchema,
      dataSourceId: "entities",
      requiredPermission: "public",
      layout: { component: StoryfoldList },
    },
  },
});

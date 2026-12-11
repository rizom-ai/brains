import { SdkError } from "@brains/contracts";
import {
  DRAWN_KINDS,
  DRAWN_PIECE_ID,
  STRIP_DEPTHS,
  drawnPieceLine,
  drawnPieceUrl,
  paperstagePieceMetadataSchema,
  paperstageSetMetadataSchema,
  setPieces,
  withPieceLine,
  type StripDepth,
} from "@brains/paperstage-format";
import type { EntityOf, EntityReader } from "@brains/sdk/entities";
import {
  defineServicePlugin,
  defineStudioWorkspace,
  defineWorkspaceAction,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  serviceRuntime,
  type ClassRuntimeStateStore,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { paperstage } from "./paperstage";
import { paperstagePiece } from "./paperstage-piece";
import { paperstageSet } from "./paperstage-set";

/** The newest pieces the page lists: a Studio list holds no more. */
const MAX_PIECES = 200;

type ShelfSchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  published: z.ZodBoolean;
}>;

const shelfSchema: ShelfSchema = z.object({
  id: z.string(),
  title: z.string(),
  published: z.boolean(),
});

type PieceSchema = z.ZodObject<{
  id: z.ZodString;
  prompt: z.ZodOptional<z.ZodString>;
  stage: z.ZodOptional<z.ZodString>;
  kind: z.ZodOptional<z.ZodEnum<{ piece: "piece"; strip: "strip" }>>;
  depth: z.ZodOptional<z.ZodEnum<{ [D in StripDepth]: D }>>;
  drawnAt: z.ZodString;
  hidden: z.ZodBoolean;
  shelves: z.ZodArray<z.ZodString>;
  usedIn: z.ZodArray<z.ZodString>;
}>;

const pieceSchema: PieceSchema = z.object({
  id: z.string(),
  prompt: z.string().optional(),
  stage: z.string().optional(),
  kind: z.enum(DRAWN_KINDS).optional(),
  depth: z.enum(STRIP_DEPTHS).optional(),
  drawnAt: z.string(),
  hidden: z.boolean(),
  /** The ids of the shelves that hold it. */
  shelves: z.array(z.string()),
  /** The titles of the talks that put it on a screen. */
  usedIn: z.array(z.string()),
});

type DrawnPiecesDataSchema = z.ZodObject<{
  pieces: z.ZodArray<PieceSchema>;
  shelves: z.ZodArray<ShelfSchema>;
}>;

const drawnPiecesDataSchema: DrawnPiecesDataSchema = z.object({
  pieces: z.array(pieceSchema),
  shelves: z.array(shelfSchema),
});

type DrawnPiecesData = z.output<typeof drawnPiecesDataSchema>;
type DrawnPiece = z.output<typeof pieceSchema>;

const pieceInput = z.object({ pieceId: z.string().regex(DRAWN_PIECE_ID) });

/** Put a drawn piece on a shelf: a line added to the set's body. */
export const addToShelfAction: ReturnType<
  typeof defineWorkspaceAction<
    "add-to-shelf",
    z.ZodObject<{ pieceId: z.ZodString; setId: z.ZodString }>,
    z.ZodObject<{ added: z.ZodBoolean }>
  >
> = defineWorkspaceAction({
  name: "add-to-shelf",
  label: "Add to shelf",
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: pieceInput.extend({ setId: z.string().min(1) }),
  output: z.object({ added: z.boolean() }),
});

/** Keep a drawn piece out of the list. */
export const hidePieceAction: ReturnType<
  typeof defineWorkspaceAction<
    "hide",
    z.ZodObject<{ pieceId: z.ZodString }>,
    z.ZodObject<{ hidden: z.ZodBoolean }>
  >
> = defineWorkspaceAction({
  name: "hide",
  label: "Hide",
  permission: "admin",
  input: pieceInput,
  output: z.object({ hidden: z.boolean() }),
});

/** Bring a hidden piece back into the list. */
export const showPieceAction: ReturnType<
  typeof defineWorkspaceAction<
    "show",
    z.ZodObject<{ pieceId: z.ZodString }>,
    z.ZodObject<{ shown: z.ZodBoolean }>
  >
> = defineWorkspaceAction({
  name: "show",
  label: "Show",
  permission: "admin",
  input: pieceInput,
  output: z.object({ shown: z.boolean() }),
});

const day = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** A stage's name as a word: `night` is Night. */
const stageLabel = (stage: string): string =>
  stage.charAt(0).toUpperCase() + stage.slice(1).replace(/-/g, " ");

/** Names, two at most and then how many more. */
function names(titles: readonly string[]): string {
  const [first, second, ...rest] = titles;
  return (
    [first, second].filter(Boolean).join(", ") +
    (rest.length > 0 ? ` and ${rest.length} more` : "")
  );
}

function pieceMetadata(
  piece: DrawnPiece,
  shelves: readonly z.output<typeof shelfSchema>[],
): string[] {
  const on = shelves
    .filter((shelf) => piece.shelves.includes(shelf.id))
    .map((shelf) => shelf.title);
  return [
    ...(piece.stage ? [stageLabel(piece.stage)] : []),
    ...(piece.kind === "strip" && piece.depth ? [`Strip, ${piece.depth}`] : []),
    day.format(new Date(piece.drawnAt)),
    ...(on.length > 0 ? [`On ${names(on)}`] : []),
    ...(piece.usedIn.length > 0 ? [`Used in ${names(piece.usedIn)}`] : []),
  ];
}

function pieceActions(
  piece: DrawnPiece,
  shelves: readonly z.output<typeof shelfSchema>[],
): Array<
  | {
      action: typeof addToShelfAction;
      input: { pieceId: string; setId: string };
      form: {
        presentation: "disclosure";
        submitLabel: string;
        fields: {
          setId: {
            label: string;
            control: "select";
            options: { value: string; label: string }[];
          };
        };
      };
    }
  | { action: typeof hidePieceAction; input: { pieceId: string } }
  | { action: typeof showPieceAction; input: { pieceId: string } }
> {
  if (piece.hidden)
    return [{ action: showPieceAction, input: { pieceId: piece.id } }];
  const open = shelves.filter((shelf) => !piece.shelves.includes(shelf.id));
  const [first] = open;
  return [
    ...(first
      ? [
          {
            action: addToShelfAction,
            input: { pieceId: piece.id, setId: first.id },
            form: {
              presentation: "disclosure" as const,
              submitLabel: "Add",
              fields: {
                setId: {
                  label: "Shelf",
                  control: "select" as const,
                  options: open.map((shelf) => ({
                    value: shelf.id,
                    label: shelf.published
                      ? shelf.title
                      : `${shelf.title} (draft)`,
                  })),
                },
              },
            },
          },
        ]
      : []),
    { action: hidePieceAction, input: { pieceId: piece.id } },
  ];
}

/**
 * Drawn pieces, under Library: what visitors had the brain draw, newest
 * first, for the owner to put on a shelf or hide. A piece joins a shelf
 * only from here.
 */
export const drawnPiecesWorkspace: ReturnType<
  typeof defineStudioWorkspace<
    "drawn-pieces",
    typeof drawnPiecesDataSchema,
    [typeof addToShelfAction, typeof hidePieceAction, typeof showPieceAction]
  >
> = defineStudioWorkspace({
  id: "drawn-pieces",
  label: "Drawn pieces",
  priority: 40,
  permission: "admin",
  section: "library",
  data: drawnPiecesDataSchema,
  actions: [addToShelfAction, hidePieceAction, showPieceAction],
  view: ({ data }) => {
    const hidden = data.pieces.filter((piece) => piece.hidden).length;
    return {
      title: "Drawn pieces",
      blocks: [
        {
          type: "list" as const,
          id: "drawn-pieces",
          empty: "Nothing here yet.",
          presentation: "gallery" as const,
          filter: {
            label: "Show",
            defaultValue: "shown",
            options: [
              {
                value: "shown",
                label: "Shown",
                count: data.pieces.length - hidden,
              },
              { value: "hidden", label: "Hidden", count: hidden },
            ],
          },
          items: data.pieces.map((piece) => {
            const title = piece.prompt ?? "A drawn piece";
            return {
              id: piece.id,
              title,
              picture: { src: drawnPieceUrl(piece.id), alt: title },
              metadata: pieceMetadata(piece, data.shelves),
              filterValues: [piece.hidden ? "hidden" : "shown"],
              actions: pieceActions(piece, data.shelves),
            };
          }),
        },
      ],
    };
  },
});

const hiddenSchema: z.ZodObject<{ hiddenAt: z.ZodString }> = z.object({
  hiddenAt: z.string(),
});
type HiddenStore = ClassRuntimeStateStore<z.output<typeof hiddenSchema>>;

/** The pieces, the shelves and the talks, as the owner reads them. */
export async function loadDrawnPieces(
  entities: EntityReader,
  hidden: Pick<HiddenStore, "list">,
): Promise<DrawnPiecesData> {
  const [listed, sets, talks, hiddenRecords] = await Promise.all([
    // A piece's drawings in the other families are kept as pieces too (at
    // most three each): they are left out, so read enough to fill the page.
    entities.list(paperstagePiece, {
      limit: MAX_PIECES * 4,
      sort: [{ field: "created", direction: "desc" }],
    }),
    entities.list(paperstageSet),
    entities.list(paperstage),
    hidden.list(),
  ]);
  const pieces = listed
    .filter((piece) => DRAWN_PIECE_ID.test(piece.id))
    .slice(0, MAX_PIECES);
  const hiddenIds = new Set(hiddenRecords.map((record) => record.key));
  const shelves = sets
    .flatMap((set) => {
      const metadata = paperstageSetMetadataSchema.safeParse(set.metadata);
      if (!metadata.success) return [];
      return [
        {
          id: set.id,
          title: metadata.data.title,
          published: metadata.data.status === "published",
          holds: new Set(setPieces(set.content).map((piece) => piece.id)),
        },
      ];
    })
    .sort((a, b) => a.title.localeCompare(b.title));
  return {
    shelves: shelves.map(({ id, title, published }) => ({
      id,
      title,
      published,
    })),
    pieces: pieces.map((piece) => {
      const metadata = paperstagePieceMetadataSchema.safeParse(piece.metadata);
      const asked = metadata.success ? metadata.data : undefined;
      return {
        id: piece.id,
        ...(asked?.prompt ? { prompt: asked.prompt } : {}),
        ...(asked?.stage ? { stage: asked.stage } : {}),
        ...(asked?.kind ? { kind: asked.kind } : {}),
        ...(asked?.depth ? { depth: asked.depth } : {}),
        drawnAt: piece.created,
        hidden: hiddenIds.has(piece.id),
        shelves: shelves
          .filter((shelf) => shelf.holds.has(piece.id))
          .map((shelf) => shelf.id),
        usedIn: talks
          .filter((talk) => talk.content.includes(piece.id))
          .map((talk) => talk.metadata.title),
      };
    }),
  };
}

/** A set as stored, its pieces named by reference, as the owner reads it. */
async function storedSet(
  entities: EntityReader,
  id: string,
): Promise<{
  entity: EntityOf<typeof paperstageSet>;
  title: string;
  published: boolean;
}> {
  const entity = await entities.get(paperstageSet, id);
  if (!entity)
    throw new SdkError("not_found", { publicMessage: "No such shelf" });
  return {
    entity,
    title: entity.metadata.title,
    published: entity.metadata.status === "published",
  };
}

/** A drawn piece's line for a set, from what was asked for it. */
async function pieceLine(
  entities: EntityReader,
  pieceId: string,
): Promise<{ line: string; prompt: string | undefined }> {
  const piece = await entities.get(paperstagePiece, pieceId);
  if (!piece)
    throw new SdkError("not_found", { publicMessage: "No such piece" });
  const metadata = paperstagePieceMetadataSchema.safeParse(piece.metadata);
  const asked = metadata.success ? metadata.data : undefined;
  return {
    prompt: asked?.prompt,
    line: drawnPieceLine({
      id: piece.id,
      prompt: asked?.prompt,
      kind: asked?.kind,
      depth: asked?.depth,
    }),
  };
}

const drawnPiecesConfigSchema: z.ZodObject<
  Record<never, never>,
  z.core.$strict
> = z.strictObject({});

/**
 * The owner's review of drawn pieces in Studio, installed with the
 * paperstage packages: a drawn piece never joins a shelf by itself.
 */
export const paperstageDrawnPiecesPackage: ServicePackageDefinition<
  typeof drawnPiecesConfigSchema
> = defineServicePlugin(
  {
    id: "paperstage-drawn-pieces",
    config: drawnPiecesConfigSchema,
    setup: () => {
      let hidden: HiddenStore | undefined;
      return {
        hidden: (runtime: ServiceRuntime): HiddenStore => {
          hidden ??= runtime.classRuntimeState.scoped({
            namespace: "paperstage-drawn-pieces-hidden",
            schema: hiddenSchema,
          });
          return hidden;
        },
      };
    },
  },
  {
    studioWorkspaces: (context) => {
      const runtime = serviceRuntime(context);
      const hidden = context.state.hidden(runtime);
      return [
        drawnPiecesWorkspace.bind(context, {
          load: ({ entities }) => loadDrawnPieces(entities, hidden),
          actions: [
            addToShelfAction.bind(
              context,
              async ({ input, entities, permissions, caller }) => {
                if (!permissions.allows(paperstageSet, "update"))
                  throw new SdkError("permission_denied", {
                    publicMessage: "You may not change shelves",
                  });
                const set = await storedSet(entities, input.setId);
                const { line } = await pieceLine(entities, input.pieceId);
                const content = withPieceLine(set.entity.content, line);
                if (content === set.entity.content) return { added: false };
                await runtime.entityWrites.updateEntity({
                  entity: { ...set.entity, content },
                  options: {
                    expectedContentHash: set.entity.contentHash,
                    ...(caller
                      ? {
                          eventContext: {
                            actor: { kind: "user", userId: caller.actor.id },
                            interfaceType: "studio",
                          },
                        }
                      : {}),
                  },
                });
                return { added: true };
              },
              async ({ input, entities }) => {
                const set = await storedSet(entities, input.setId);
                const { prompt } = await pieceLine(entities, input.pieceId);
                const what = prompt ? `"${prompt}"` : "this piece";
                return {
                  summary: set.published
                    ? `Add ${what} to ${set.title}? The shelf is published, so visitors can pick it.`
                    : `Add ${what} to ${set.title}?`,
                  revision: set.entity.contentHash,
                };
              },
            ),
            hidePieceAction.bind(context, async ({ input }) => {
              await hidden.set(input.pieceId, {
                hiddenAt: new Date().toISOString(),
              });
              return { hidden: true };
            }),
            showPieceAction.bind(context, async ({ input }) => {
              await hidden.delete(input.pieceId);
              return { shown: true };
            }),
          ],
        }),
      ];
    },
  },
);

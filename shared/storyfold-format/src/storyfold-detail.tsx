import type { CSSProperties, JSX } from "react";
import { MarkdownContent } from "@rizom/brain-ui";
import { z } from "@brains/utils/zod";
import {
  ANCHORS,
  DEPTHS,
  IMAGE_ID,
  PART_MOVES,
  ROLES,
  SCREEN_MOVES,
  SIDES,
  SIZES,
  VIEWS,
} from "./parse";
import { STAGE_NAME } from "./metadata";
import storyfoldCss from "./storyfold.css" with { type: "text" };

// The parsed storyfold as the data source hands it over, checked again here
// because the template's own schema only proves it is JSON.
const timing = {
  place: z.enum(ANCHORS),
  beat: z.number().int().nonnegative(),
  enter: z.enum(PART_MOVES).optional(),
  leave: z.number().int().nonnegative().optional(),
  exit: z.enum(PART_MOVES).optional(),
  from: z.enum(SIDES).optional(),
  keep: z.boolean().optional(),
  depth: z.enum(DEPTHS).optional(),
};
const blockSchema = z.object({
  kind: z.literal("block"),
  order: z.number().int(),
  markdown: z.string(),
  heading: z.boolean().optional(),
  id: z.string().optional(),
  ...timing,
});
const actorSchema = z.object({
  kind: z.literal("actor"),
  order: z.number().int(),
  src: z.string(),
  alt: z.string(),
  size: z.enum(SIZES),
  id: z.string().optional(),
  on: z.string().optional(),
  pivot: z.enum(ANCHORS).optional(),
  ...timing,
});
const threadSchema = z.object({
  kind: z.literal("thread"),
  order: z.number().int(),
  place: z.enum(ANCHORS),
  beat: z.number().int().nonnegative(),
  leave: z.number().int().nonnegative().optional(),
  keep: z.boolean().optional(),
  id: z.string().optional(),
  ends: z.tuple([z.string(), z.string()]),
  straight: z.boolean().optional(),
});
const faceSchema = z.object({
  parts: z.array(
    z.discriminatedUnion("kind", [blockSchema, actorSchema, threadSchema]),
  ),
  beats: z.number().int().nonnegative(),
  removes: z
    .array(z.object({ name: z.string(), beat: z.number().int().nonnegative() }))
    .default([]),
});
const screenFields = {
  id: z.string(),
  title: z.string(),
  label: z.string(),
  role: z.enum(ROLES),
  move: z.enum(SCREEN_MOVES),
  heading: z.union([z.enum(ANCHORS), z.literal("hidden")]),
  clear: z.boolean(),
  view: z.enum(VIEWS).optional(),
  notes: z.array(z.string()),
  faces: z.array(faceSchema),
};
const screenSchema = z.object({
  ...screenFields,
  details: z.array(z.object(screenFields)),
});
const modelSchema = z.object({
  screens: z.array(screenSchema),
  path: z.array(
    z.object({
      screen: z.number().int().nonnegative(),
      recall: z.literal(true).optional(),
    }),
  ),
});
const detailPropsSchema = z.object({
  title: z.string(),
  model: modelSchema,
  images: z.record(z.string(), z.string()).default({}),
  /** The stage it states, if any: a malformed name is dropped. */
  stage: z.string().regex(STAGE_NAME).nullable().optional().catch(undefined),
  /** The storyfold's id, for asking during a showing. */
  id: z.string().nullable().optional(),
  /** Behind the curtain: ridges when the storyfold names none; a stage may hide it. */
  backdrop: z.string().nullable().optional(),
  /** Who made it: the title card's eyebrow on the rizom stage. */
  author: z.string().nullable().optional(),
});

type BlockView = z.output<typeof blockSchema>;
type ActorView = z.output<typeof actorSchema>;
type ThreadView = z.output<typeof threadSchema>;
type FaceView = z.output<typeof faceSchema>;
type ScreenView = z.output<typeof screenSchema>;
type DetailView = Omit<ScreenView, "details">;
type Images = Readonly<Record<string, string>>;

/** Paths and web URLs; anything else (a `javascript:` URL) is not shown. */
const SAFE_SRC = /^(https?:\/\/|\/|\.{1,2}\/|[\w-]+\/)/i;

function timingAttributes(
  part: BlockView | ActorView,
): Record<string, string | number> {
  const attributes: Record<string, string | number> = {
    "data-beat": part.beat,
  };
  if (part.enter !== undefined) attributes["data-enter"] = part.enter;
  if (part.leave !== undefined) attributes["data-leave"] = part.leave;
  if (part.exit !== undefined) attributes["data-exit"] = part.exit;
  if (part.from !== undefined) attributes["data-from"] = part.from;
  if (part.keep) attributes["data-keep"] = "";
  if (part.depth !== undefined) attributes["data-depth"] = part.depth;
  if (part.id !== undefined) attributes["data-name"] = part.id;
  if (part.kind === "actor" && part.pivot !== undefined)
    attributes["data-pivot"] = part.pivot;
  return attributes;
}

const layer = (order: number): CSSProperties => ({ zIndex: order + 10 });

function Block({
  part,
  maker,
}: {
  part: BlockView;
  /** Set on the curtain's words: a title card under its maker's name. */
  maker?: string | undefined;
}): JSX.Element {
  const classes = ["sf-part", "sf-block"];
  if (part.heading) classes.push("sf-heading");
  if (maker !== undefined) classes.push("sf-title-card");
  return (
    <div className={classes.join(" ")} {...timingAttributes(part)}>
      <div className="sf-body" {...(maker && { "data-maker": maker })}>
        <MarkdownContent markdown={part.markdown} className="sf-prose" />
      </div>
    </div>
  );
}

function ActorImage({
  actor,
  images,
}: {
  actor: ActorView;
  images: Images;
}): JSX.Element | null {
  // An image entity's id shows the bytes the data source read for it; one it
  // could not read is left out rather than shown broken.
  const src = IMAGE_ID.test(actor.src)
    ? images[actor.src]
    : SAFE_SRC.test(actor.src)
      ? actor.src
      : undefined;
  if (src === undefined) return null;
  return <img src={src} alt={actor.alt} draggable={false} />;
}

/** A line between two named layers; the script lays and draws it. */
function Thread({ part }: { part: ThreadView }): JSX.Element {
  return (
    <div
      className="sf-part sf-thread"
      aria-hidden="true"
      data-beat={part.beat}
      data-ends={JSON.stringify(part.ends)}
      {...(part.straight && { "data-straight": "" })}
      {...(part.leave !== undefined && { "data-leave": part.leave })}
      {...(part.keep && { "data-keep": "" })}
      {...(part.id !== undefined && { "data-name": part.id })}
      style={layer(part.order)}
    >
      <div className="sf-body" />
    </div>
  );
}

function Actor({
  actor,
  children,
  images,
  elsewhere,
}: {
  actor: ActorView;
  children: ActorView[][];
  images: Images;
  /** Its parent stands on an earlier screen: the script stands it there. */
  elsewhere?: boolean;
}): JSX.Element {
  const own = children[actor.order] ?? [];
  return (
    <div
      className="sf-part sf-actor"
      data-place={actor.place}
      data-size={actor.size}
      {...(elsewhere && actor.on !== undefined && { "data-on": actor.on })}
      style={layer(actor.order)}
      {...timingAttributes(actor)}
    >
      <div className="sf-body">
        <ActorImage actor={actor} images={images} />
        {own.map((child) => (
          <Actor
            key={child.order}
            actor={child}
            children={children}
            images={images}
          />
        ))}
      </div>
    </div>
  );
}

/** One face: text blocks grouped at their anchors, actors nested on their parents. */
function Face({
  face,
  side,
  images,
  backdrop,
  maker,
}: {
  face: FaceView;
  side: "front" | "back";
  images: Images;
  backdrop?: string | undefined;
  maker?: string | undefined;
}): JSX.Element {
  const anchors = new Map<string, BlockView[]>();
  const actorsById = new Map<string, ActorView>();
  const roots: ActorView[] = [];
  const children: ActorView[][] = [];
  const threads: ThreadView[] = [];
  for (const part of face.parts) {
    if (part.kind === "block") {
      anchors.set(part.place, [...(anchors.get(part.place) ?? []), part]);
      continue;
    }
    if (part.kind === "thread") {
      threads.push(part);
      continue;
    }
    const parent = part.on !== undefined ? actorsById.get(part.on) : undefined;
    if (parent)
      children[parent.order] = [...(children[parent.order] ?? []), part];
    else roots.push(part);
    if (part.id !== undefined) actorsById.set(part.id, part);
  }
  return (
    <div
      className="sf-face"
      data-face={side}
      {...(face.removes.length > 0 && {
        "data-removes": JSON.stringify(face.removes),
      })}
    >
      {backdrop !== undefined && (
        <Backdrop backdrop={backdrop} images={images} />
      )}
      {[...anchors].map(([place, blocks]) => (
        <div
          key={place}
          className="sf-anchor"
          data-place={place}
          style={layer(blocks[0]?.order ?? 0)}
        >
          {blocks.map((block) => (
            <Block key={block.order} part={block} maker={maker} />
          ))}
        </div>
      ))}
      {roots.map((actor) => (
        <Actor
          key={actor.order}
          actor={actor}
          children={children}
          images={images}
          elsewhere={actor.on !== undefined}
        />
      ))}
      {threads.map((thread) => (
        <Thread key={thread.order} part={thread} />
      ))}
    </div>
  );
}

/** The curtain's backdrop, layered into the haze behind its title. */
function Backdrop({
  backdrop,
  images,
}: {
  backdrop: string;
  images: Images;
}): JSX.Element | null {
  if (backdrop === "none") return null;
  const src =
    backdrop === "ridges"
      ? undefined
      : IMAGE_ID.test(backdrop)
        ? images[backdrop]
        : SAFE_SRC.test(backdrop)
          ? backdrop
          : undefined;
  if (backdrop !== "ridges" && src === undefined) return null;
  return (
    <div
      className="sf-part sf-backdrop-layer"
      data-beat={0}
      data-from="bottom"
      aria-hidden="true"
    >
      <div className="sf-body">
        {backdrop === "ridges" ? (
          [3, 2, 1].map((depth) => (
            <div key={depth} className={`sf-ridge sf-ridge-${depth}`} />
          ))
        ) : (
          <img className="sf-backdrop" src={src} alt="" />
        )}
      </div>
    </div>
  );
}

function Screen({
  screen,
  title,
  images,
  backdrop,
  detailOf,
  maker,
}: {
  screen: ScreenView | DetailView;
  title: string;
  images: Images;
  backdrop?: string;
  detailOf?: number;
  maker?: string | undefined;
}): JSX.Element {
  const classes = ["sf-screen"];
  if (!screen.title) classes.push("sf-curtain");
  if (detailOf !== undefined) classes.push("sf-detail");
  return (
    <section
      className={classes.join(" ")}
      id={screen.id}
      aria-label={screen.label || title}
      data-label={screen.label}
      data-role={screen.role}
      data-move={screen.move}
      {...(screen.clear && { "data-clear": "" })}
      {...(screen.view !== undefined && { "data-view": screen.view })}
      {...(detailOf !== undefined && { "data-parent": detailOf })}
    >
      <div className="sf-flipper">
        {screen.faces.map((face, f) => (
          <Face
            key={f}
            face={face}
            side={f === 0 ? "front" : "back"}
            images={images}
            backdrop={
              f === 0 && !screen.title && detailOf === undefined
                ? backdrop
                : undefined
            }
            maker={
              !screen.title && detailOf === undefined
                ? (maker ?? "")
                : undefined
            }
          />
        ))}
      </div>
    </section>
  );
}

/** Script-safe JSON: a `<` never closes the script element. */
const scriptJson = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, "\\u003c");

/**
 * The storyfold page: an outline of every screen, readable and printable as it
 * stands, which the storyfold script turns into the live presentation.
 */
export function StoryfoldDetail(props: unknown): JSX.Element {
  const parsed = detailPropsSchema.safeParse(props);
  if (!parsed.success) {
    return (
      <div className="storyfold">
        <style>{storyfoldCss}</style>
        <p style={{ padding: "2rem" }}>This storyfold could not be shown.</p>
      </div>
    );
  }
  const { title, model, images, stage, id, author } = parsed.data;
  const backdrop = parsed.data.backdrop ?? "ridges";
  return (
    <div
      className="storyfold"
      data-storyfold=""
      data-title={title}
      {...(stage && { "data-stage": stage })}
      {...(id ? { "data-storyfold-id": id } : {})}
    >
      <style>{storyfoldCss}</style>
      <div className="sf-stage">
        {model.screens.flatMap((screen, index) => [
          <Screen
            key={screen.id}
            screen={screen}
            title={title}
            images={images}
            backdrop={backdrop}
            maker={author ?? undefined}
          />,
          ...screen.details.map((detail) => (
            <Screen
              key={detail.id}
              screen={detail}
              title={title}
              images={images}
              detailOf={index}
            />
          )),
        ])}
      </div>
      <script
        type="application/json"
        className="sf-path"
        dangerouslySetInnerHTML={{ __html: scriptJson(model.path) }}
      />
    </div>
  );
}

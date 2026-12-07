/**
 * The storyfold format's brain side. The format itself (the parser, the
 * outline renderer, the stage script and stylesheet) is the `storyfold`
 * library; this package adds what a brain needs on top: the frontmatter as a
 * brain schema, the page as a template, and where the script is served.
 */
export {
  ANCHORS,
  IMAGE_ID,
  PART_MOVES,
  ROLES,
  SCREEN_MOVES,
  SIDES,
  SIZES,
  STAGE_NAME,
  STORYFOLD_STAGES,
  firstHeading,
  parseAttributes,
  parseStoryfold,
  plainLabel,
  sideOf,
  slugify,
  type ActorPart,
  type Anchor,
  type BlockPart,
  type Face,
  type Part,
  type PartMove,
  type PathEntry,
  type Removal,
  type Role,
  type Screen,
  type ScreenMove,
  type Side,
  type Size,
  type StoryfoldModel,
} from "storyfold";
export {
  storyfoldMetadataSchema,
  storyfoldStatusSchema,
  type StoryfoldMetadata,
  type StoryfoldStage,
} from "./metadata";
export { StoryfoldDetail } from "./storyfold-detail";
export { STORYFOLD_SCRIPT_SRC, storyfoldScript } from "./storyfold-script";

/**
 * The paperstage format's brain side. The format itself (the parser, the
 * outline renderer, the stage script and stylesheet) is the `paperstage`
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
  PAPERSTAGE_PAPERS,
  PAPERSTAGE_STAGES,
  PAPERSTAGE_FAMILIES,
  STAGE_FAMILIES,
  ONE_INK_STAGES,
  stageFamily,
  inkPixel,
  type PaperstageFamily,
  CUTOUT_SETS,
  cutoutArt,
  cutoutImages,
  cutoutPalette,
  type CutoutPiece,
  type CutoutSet,
  firstHeading,
  parseAttributes,
  parsePaperstage,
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
  type PaperstageModel,
} from "paperstage";
export {
  paperstageAction,
  paperstageActionSchema,
  paperstageMetadataSchema,
  paperstageStatusSchema,
  type PaperstageAction,
  type PaperstageMetadata,
  type PaperstageStage,
} from "./metadata";
export { workshop as paperstageWorkshop } from "paperstage/workshop";
export { PaperstageDetail } from "./paperstage-detail";
export { PAPERSTAGE_SCRIPT_SRC, paperstageScript } from "./paperstage-script";
export {
  FLAT_INK_LOGIC,
  FLAT_INK_SCRIPT_SRC,
  flatInkScript,
  inkFlatSvg,
  withCurrentFlatTones,
} from "./flat-ink";
export { paperstageLiveScript } from "./live-script";
export {
  PAPERSTAGE_SHELVES,
  drawnPieceLine,
  paperstageSetMetadataSchema,
  paperstageShelfSchema,
  servedPieceUrl,
  setPieces,
  withPieceLine,
  type DrawnPieceOnSet,
  type PaperstageSetMetadata,
  type PaperstageShelf,
  type SetPiece,
  type SetPieceType,
} from "./sets";
export {
  familyDrawingFrom,
  familyDrawingId,
  familyDrawingUrl,
  pictureFamily,
  redrawPieceInputSchema,
  redrawPieceJobContract,
  redrawPrompt,
  resolveFamilyImages,
  type FamilyDrawings,
  type RedrawPieceInput,
} from "./drawings";
export {
  DRAWN_PIECE_ID,
  DRAWN_PIECE_PATH,
  drawnPieceUrl,
  drawPieceInputSchema,
  drawPieceJobContract,
  drawPrompt,
  drawStripPrompt,
  DRAWN_KINDS,
  DRAWN_FAMILIES,
  drawFamily,
  drawStyle,
  DRAW_STYLES,
  type DrawStyle,
  STRIP_DEPTHS,
  type DrawnFamily,
  type DrawnKind,
  type StripDepth,
  paperstagePieceMetadataSchema,
  type DrawPieceInput,
  type PaperstagePieceMetadata,
} from "./pieces";
export {
  writeOutlineInputSchema,
  writeOutlineJobContract,
  writtenOutlineFile,
  writtenOutlineSchema,
  type WriteOutlineInput,
  type WrittenOutline,
} from "./outlines";
export {
  outlineHeadings,
  outlineWords,
  tidiedOutlineSchema,
  tidyOutlineInputSchema,
  tidyOutlineJobContract,
  type TidiedOutline,
  type TidyOutlineInput,
} from "./tidy";
export { PAPERSTAGE_POSTER_CSS, PHONE_QUERY, PaperstagePoster } from "./poster";
export { INKED_PATH, inkedImage, inkedImageUrl, isOneInk } from "./ink";
export {
  FLAT_TONES,
  flatFill,
  nearestFlatTone,
  pieceArt,
  piecePalette,
  type FlatTone,
} from "./piece-art";
export {
  BROWSER_USE_KINDS,
  USE_BEACON_SCRIPT,
  USE_BEACON_SRC,
  USE_EVENTS_PATH,
  type BrowserUseKind,
} from "./use-beacon";
export { EMBED_PATH, embedAddresses, embeddableMarkdown } from "./embed";
export {
  STAGE_FONTS,
  STAGE_FONT_FAMILIES,
  STAGE_FONT_SHEETS,
  stageFontPreloads,
} from "./stage-fonts";

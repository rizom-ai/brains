/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { systemFieldStyles } from "./studio-system-fields.styles";
import { Button } from "@brains/app-ui-react";
import {
  useLayoutEffect,
  useState,
  useRef,
  type MouseEvent,
  type ReactElement,
  type RefObject,
} from "react";
import { z } from "@brains/utils/zod";
import { historyEntry, tabPlace } from "./tab-places";
import { studioEntityPath } from "../../src/studio-paths";
import { isPlainLinkClick } from "./link-click";
import { getStudioRouterBasePath } from "./studio-router";
import { headStyles } from "./studio-page-head.styles";
import { libraryStyles as library } from "./studio-library.styles";
import { StudioStatus } from "./studio-status";
import {
  editorClassName as editorClass,
  editorStyles,
} from "./studio-editor.styles";
import { StudioPageHead } from "./studio-page-head";
import { StudioNewEntry } from "./studio-new-entry";
import { StudioEntityImage } from "./studio-entity-image";
import { useDensityPreference } from "./use-density-preference";
import { usePhoneLayout } from "./use-phone-layout";
import { STUDIO_THUMBNAIL_WIDTH } from "../../src/studio-thumbnail";
import {
  entityGenerationState,
  entityRowCover,
  entityRowDate,
  entityRowExcerpt,
  entityRowStatus,
  entityTitle,
  optionLabel,
  rowDateText,
} from "./ui-utils";
import type { EntitySummary } from "./api";
import { pickedLine, refineActionLabel } from "./refine";
import {
  RefineDialog,
  RefineMark,
  RefineNoticeLine,
  useStudioRefine,
  type StudioRefine,
} from "./studio-refine";
import { refineStyles } from "./studio-refine.styles";

import {
  StudioCollectionControls,
  StudioCollectionPager,
} from "./studio-collection-controls";
import {
  StudioFolderTrail,
  StudioFolderRows,
  folderLabel,
} from "./studio-hierarchy";
import { hierarchyStyles as hierarchy } from "./studio-hierarchy.styles";

import type { StudioAppViewProps } from "./app-view-props";
import type { StudioAppModel } from "./studio-app-model";
import { PageTextsStatus } from "./section-reference";
import { LibraryView, PresentationSwitch } from "./library-view";
const libraryMode = z.object({
  provider: z.string(),
  mode: z.enum(["list", "board", "calendar"]),
});

function useLibraryPosition(
  loading: boolean,
  collection: string,
): RefObject<HTMLElement | null> {
  const list = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const main = list.current;
    const entry = historyEntry();
    if (loading || !main || !entry) return;
    const place = tabPlace(`library:${entry}`, z.number().nonnegative());
    // On desktop the list scrolls independently; on phones the page scrolls.
    const scroller =
      main.scrollHeight > main.clientHeight &&
      getComputedStyle(main).overflowY === "auto"
        ? main
        : document.scrollingElement;
    if (!scroller) return;
    if (place.saved) scroller.scrollTop = place.saved;
    const remember = (): void => place.save(scroller.scrollTop);
    window.addEventListener("pagehide", remember);
    return (): void => {
      window.removeEventListener("pagehide", remember);
      remember();
    };
  }, [loading, collection]);
  return list;
}

export function StudioLibraryPane(
  props: StudioAppViewProps & { model: StudioAppModel },
): ReactElement {
  const {
    entities,
    entityOffset,
    entityLimit,
    entityTotal,
    entityListLoading,
    schema,
    changeEntityPage,
    startCreate,
  } = props;
  const {
    activeType,
    entitySchema,
    systemDesign,
    canCreate,
    hierarchyKind,
    collectionLabel,
    entryLabel,
    pageEnd,
    collectionFiltered,
    listingHead,
  } = props.model;
  const list = useLibraryPosition(
    entityListLoading,
    JSON.stringify([props.collectionPath, props.collectionQuery]),
  );
  const refine = useStudioRefine({
    activeType,
    entityType: props.entityType,
    entities,
    entityOffset,
    entryLabel,
    collectionLabel,
    onConfirmed: props.onRefineConfirmed,
  });
  const picking = refine.picked.length > 0;
  const provider = props.workspaces.find(
    (w) =>
      w.lifecycle?.libraryViews && w.lifecycle.entityType === props.entityType,
  );
  const views = provider?.lifecycle?.libraryViews;
  const visit = historyEntry();
  const [selection, setSelection] = useState(
    () =>
      tabPlace(visit ? `library-mode:${visit}` : undefined, libraryMode).saved,
  );
  const mode =
    selection &&
    selection.provider === provider?.id &&
    views &&
    !picking &&
    (selection.mode !== "calendar" || views.calendar)
      ? selection.mode
      : "list";
  const listing = mode === "list";
  useLayoutEffect(() => {
    if (!visit || !selection || selection.provider !== provider?.id) return;
    tabPlace(`library-mode:${visit}`, libraryMode).save(selection);
  }, [visit, selection, provider?.id]);
  const [density, setDensity] = useDensityPreference();
  // Only rows with an excerpt or a cover have anything to leave out.
  const compactable = entitySchema.fields.some(
    (field) => field.column === "excerpt" || field.column === "cover",
  );
  const compact = compactable && density === "compact";
  // A thumbnail column only where an entry on this page has a cover.
  const covers =
    !compact &&
    (entities ?? []).some((entity) =>
      entityRowCover(entity, entitySchema.fields),
    );
  const refineLabel = refineActionLabel(
    refine.picked.length,
    entryLabel,
    collectionLabel,
  );
  const target = activeType?.refinesInto;
  const phone = usePhoneLayout();
  // Keep paging below folders when the collection has two separate lists.
  const phonePage = phone && !entitySchema.isSingleton && !props.folders.length;
  const page = {
    label: `${activeType?.label ?? "Entity"} pagination`,
    offset: entityOffset,
    count: Math.max(0, pageEnd - entityOffset),
    total: entityTotal,
    loading: entityListLoading,
    hasNext: entityOffset + entityLimit < entityTotal,
    onPrevious: (): void =>
      changeEntityPage(Math.max(0, entityOffset - entityLimit)),
    onNext: (): void => changeEntityPage(entityOffset + entityLimit),
  };
  const head =
    phonePage && !collectionFiltered && !props.collectionQuery.prefix
      ? { ...listingHead, metadata: listingHead.metadata?.slice(1) }
      : listingHead;
  return (
    <main
      className={editorClass("", headStyles.inset, library.listing)}
      ref={list}
      data-studio-library=""
      aria-busy={entityListLoading}
      onKeyDown={(event) => {
        // Escape puts the list back, as Cancel does.
        if (event.key === "Escape" && picking && !refine.asking) refine.clear();
      }}
    >
      {props.readError && (
        <StudioStatus tone="error">
          {entities?.length ? "Showing previously loaded entries. " : ""}
          {props.readError}
          <Button type="button" variant="ghost" onClick={props.onRetryRead}>
            Retry
          </Button>
        </StudioStatus>
      )}
      <StudioPageHead
        barMode={picking ? "focused" : undefined}
        {...(picking ? { barTitle: `${refine.picked.length} picked` } : {})}
        model={
          picking
            ? {
                ...listingHead,
                metadata: [pickedLine(refine.picked.length, entityTotal)],
              }
            : head
        }
        action={
          picking ? (
            // The page keeps one action: while entries are picked it is Refine.
            <>
              <Button type="button" variant="ghost" onClick={refine.clear}>
                Cancel
              </Button>
              <Button
                type="button"
                aria-label={refineLabel}
                data-studio-library-refine=""
                onClick={refine.ask}
              >
                <span>
                  Refine
                  <span {...stylex.props(headStyles.phoneHidden)}>
                    {refineLabel.slice("Refine".length)}
                  </span>
                </span>
              </Button>
            </>
          ) : (
            (!systemDesign || canCreate) && (
              <StudioNewEntry
                entryLabel={entryLabel}
                starters={activeType?.starters}
                disabled={!canCreate || !schema}
                onCreate={startCreate}
              />
            )
          )
        }
      />
      <RefineNoticeLine notice={props.refineNotice ?? null} />
      {refine.refusal && (
        <StudioStatus tone="error">{refine.refusal}</StudioStatus>
      )}
      {systemDesign && (
        <p
          data-studio-system-intro=""
          {...stylex.props(systemFieldStyles.collectionIntro)}
        >
          {systemDesign.intro}
        </p>
      )}
      <StudioFolderTrail
        kind={hierarchyKind}
        collectionLabel={collectionLabel}
        collectionPath={props.collectionPath}
        query={props.collectionQuery}
        trail={props.collectionTrail}
        onNavigate={props.selectFolder}
      />
      {props.pageTexts && <PageTextsStatus pageTexts={props.pageTexts} />}
      {views && !picking && (
        <PresentationSwitch
          mode={mode}
          calendar={Boolean(views.calendar)}
          onChange={(next) =>
            setSelection({ provider: provider.id, mode: next })
          }
        />
      )}
      {!entitySchema.isSingleton && (
        <StudioCollectionControls
          kind={hierarchyKind}
          query={props.collectionQuery}
          fields={entitySchema.fields}
          total={entityTotal}
          {...(listing && phonePage && { phonePage: page, collectionLabel })}
          onChange={props.onCollectionQueryChange}
          {...(listing &&
            compactable && { density, onDensityChange: setDensity })}
        />
      )}
      {!entityListLoading && (
        <StudioFolderRows
          kind={hierarchyKind}
          folders={props.folders}
          collectionPath={props.collectionPath}
          query={props.collectionQuery}
          onNavigate={props.selectFolder}
        />
      )}
      {props.folders.length > 0 && entityTotal > 0 && (
        <div className={editorClass("", hierarchy.label)}>
          <span>Entries here</span>
          <span>{entityTotal}</span>
        </div>
      )}
      {!listing &&
        provider?.lifecycle &&
        props.entityType &&
        !props.readError && (
          <LibraryView
            key={JSON.stringify([provider.id, mode, props.collectionQuery])}
            workspaceId={provider.id}
            lifecycle={provider.lifecycle}
            entityType={props.entityType}
            mode={mode}
            query={props.collectionQuery}
            phone={phone}
            open={props.openEntity}
          />
        )}
      {listing &&
        !phonePage &&
        !entitySchema.isSingleton &&
        entityTotal > 0 && <StudioCollectionPager {...page} />}
      {listing && entityListLoading && (
        <StudioStatus className={editorClass("", library.empty)}>
          Loading entries…
        </StudioStatus>
      )}
      {listing &&
        !entityListLoading &&
        (entities ?? []).map((entity, index) => (
          <LibraryRow
            key={entity.id}
            entity={entity}
            index={String(entityOffset + index + 1).padStart(2, "0")}
            view={props}
            refine={refine}
            picking={picking}
            compact={compact}
            phone={phone}
            covers={covers}
          />
        ))}
      {listing &&
        !props.readError &&
        !entityListLoading &&
        entities?.length === 0 &&
        props.folders.length === 0 && (
          <StudioStatus className={editorClass("", library.empty)}>
            {props.collectionQuery.q ||
            props.collectionQuery.status ||
            props.collectionQuery.visibility !== "all"
              ? "No entries match these filters. Clear or change the filters to try again."
              : canCreate
                ? "Nothing here yet — start the first entry."
                : "No entries are available in this collection."}
            {collectionFiltered &&
              props.collectionQuery.prefix &&
              props.collectionQuery.scope === "folder" && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    props.onCollectionQueryChange({
                      ...props.collectionQuery,
                      scope: "collection",
                      offset: 0,
                    })
                  }
                >
                  Search whole collection
                </Button>
              )}
          </StudioStatus>
        )}
      {refine.asking && props.entityType && target && (
        <RefineDialog
          entityType={props.entityType}
          entryLabel={entryLabel}
          collectionLabel={collectionLabel}
          targetLabel={target.label}
          picked={(entities ?? []).filter(({ id }) =>
            refine.picked.includes(id),
          )}
          onCancel={refine.closeAsk}
          onRefused={refine.refused}
          onConfirmed={(entityId) => {
            refine.confirmed(entityId);
            // Studio moves to where the refined entry is being written.
            props.selectEntityType(target.entityType);
          }}
        />
      )}
    </main>
  );
}

/**
 * One entry in the listing. Where the collection can be refined, the row
 * is the mark and the entry side by side, each its own control; anywhere
 * else it is the entry alone, as it always was.
 */
function LibraryRow(props: {
  entity: EntitySummary;
  index: string;
  view: StudioAppViewProps & { model: StudioAppModel };
  refine: StudioRefine;
  picking: boolean;
  /** One line per entry: no excerpt or cover. */
  compact: boolean;
  /** Whether rows on this page give a column to covers. */
  covers: boolean;
  phone: boolean;
}): ReactElement {
  const { entity, view, refine, phone } = props;
  const { systemDesign, entitySchema } = view.model;
  const query = view.collectionQuery;
  const title = entityTitle(entity, entity.path?.at(-1));
  const generation = entityGenerationState(entity);
  const status = entityRowStatus(entity, entitySchema.fields);
  const rowDate = entityRowDate(entity, entitySchema.fields);
  const excerpt = props.compact
    ? null
    : entityRowExcerpt(entity, entitySchema.fields);
  const covered = props.covers;
  const coverImage = entityRowCover(entity, entitySchema.fields);
  // The title names the entry, so its thumbnail is decorative.
  const coverCell = covered && (!phone || coverImage) && (
    <span
      data-studio-row-cover=""
      aria-hidden="true"
      {...stylex.props(library.cover)}
    >
      {coverImage && (
        <StudioEntityImage
          imageId={coverImage}
          thumbnailWidth={STUDIO_THUMBNAIL_WIDTH}
          alt=""
          placeholder={<span {...stylex.props(library.coverPending)} />}
          {...stylex.props(library.coverImage)}
        />
      )}
    </span>
  );
  const open = (): void => view.openEntity(entity.id, entity.entityType);
  // A row is a link, so it opens in a new tab or copies like any other; a
  // plain click opens the entry in place.
  const href = studioEntityPath(
    getStudioRouterBasePath(),
    entity.entityType,
    entity.id,
  );
  const follow = (event: MouseEvent<HTMLAnchorElement>): void => {
    if (!isPlainLinkClick(event)) return;
    event.preventDefault();
    open();
  };
  const time = (
    <time
      className={editorClass("", phone ? library.phoneTime : library.updated)}
      dateTime={rowDate.iso}
      title={rowDate.iso}
    >
      {rowDateText(rowDate)}
    </time>
  );
  const publication = status && (
    <span
      className={editorClass(
        "studio-publication-state",
        editorStyles.publication,
        props.compact && library.inlineStatus,
        phone && library.phoneStatus,
        phone && status === "published" && library.published,
      )}
    >
      {optionLabel(status)}
    </span>
  );
  const titleCell = (
    <span className={editorClass("", library.title)} title={entity.id}>
      {title}
      {(query.q || query.scope === "collection") &&
        entity.path &&
        entity.path.length > 1 && (
          <span className={editorClass("", hierarchy.context)}>
            {entity.path.slice(0, -1).map(folderLabel).join(" / ")}
          </span>
        )}
      {excerpt && (
        <span
          data-studio-row-excerpt=""
          {...stylex.props(library.excerpt, phone && library.phoneExcerpt)}
        >
          {excerpt}
        </span>
      )}
      {phone ? (
        <span {...stylex.props(library.byline)}>
          {publication}
          {status && <span aria-hidden="true">·</span>}
          {time}
        </span>
      ) : (
        publication
      )}
      {generation && (
        <span
          data-studio-generation={generation}
          className={editorClass("", editorStyles.publication)}
        >
          {generation}
        </span>
      )}
      {entity.members && (
        <span
          data-studio-row-members=""
          className={editorClass("", library.members)}
        >
          {entity.members.label}
        </span>
      )}
    </span>
  );
  const entry = (
    <>
      {coverCell}
      {titleCell}
      {!phone && time}
    </>
  );
  if (refine.available && !systemDesign) {
    const picked = refine.picked.includes(entity.id);
    return (
      <div
        data-studio-row=""
        {...(props.picking && { "data-picking": "" })}
        className={editorClass(
          "",
          library.row,
          editorStyles.listingRow,
          covered && library.covered,
          phone && library.phoneEntry,
          refineStyles.row,
          props.compact && library.compact,
          picked && refineStyles.rowPicked,
        )}
      >
        <RefineMark
          index={props.index}
          title={title}
          picked={picked}
          onToggle={() => refine.toggle(entity.id)}
        />
        <a
          href={href}
          data-studio-record=""
          {...stylex.props(refineStyles.open)}
          onClick={follow}
        >
          {entry}
        </a>
      </div>
    );
  }
  return (
    <a
      href={href}
      className={editorClass(
        "",
        library.row,
        library.recordLink,
        editorStyles.listingRow,
        covered && library.covered,
        phone && library.phoneEntry,
        props.compact && library.compact,
      )}
      data-studio-record=""
      onClick={follow}
    >
      {!phone && (
        <span className={editorClass("", library.index)}>{props.index}</span>
      )}
      {entry}
    </a>
  );
}

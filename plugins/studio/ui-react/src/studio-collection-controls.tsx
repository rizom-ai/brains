/** @jsxImportSource react */
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { Button, NativeSelect } from "@brains/app-ui-react";
import {
  studioCollectionQuerySchema,
  type StudioCollectionQuery,
} from "../../src/collection-query";
import type { FieldDescriptor } from "./api";
import { editorClassName } from "./studio-editor.styles";
import { collectionControlStyles as styles } from "./studio-collection-controls.styles";
import { libraryStyles as library } from "./studio-library.styles";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { StudioSearchField } from "./studio-search-field";
import type { HierarchyKind } from "./studio-hierarchy";
import { optionLabel } from "./ui-utils";
import type { RowDensity } from "./use-density-preference";

/** Presentation only: Library and Chat retain their own query contracts. */
export function StudioCollectionBar(props: {
  label: string;
  searchLabel: string;
  /** Flat phone listings group the count, density and paging below search. */
  phoneListing?: { page: CollectionPage; placeholder: string };
  search: string;
  onSearch: (value: string) => void;
  filterLabel: string;
  filterCount: number;
  filtered: boolean;
  matchingCount?: number;
  onClear: () => void;
  children: ReactNode;
  /** Controls after the filters, such as how dense the rows are. */
  trailing?: ReactNode;
}): ReactElement {
  const filters = useRef<HTMLDetailsElement>(null);
  const { phoneListing } = props;
  const clear = props.filtered && (
    <Button
      type="button"
      variant="ghost"
      aria-label="Clear search and filters"
      onClick={props.onClear}
    >
      Clear
    </Button>
  );
  useEffect(() => {
    // Dialogs listen on document capture; this inner disclosure owns Escape
    // first, but only when the event originated inside its open controls.
    const dismiss = (event: KeyboardEvent): void => {
      const details = filters.current;
      if (
        event.key !== "Escape" ||
        !details?.open ||
        !(event.target instanceof Node) ||
        !details.contains(event.target)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      details.open = false;
      details.querySelector("summary")?.focus();
    };
    window.addEventListener("keydown", dismiss, true);
    return (): void => window.removeEventListener("keydown", dismiss, true);
  }, []);
  return (
    <section
      className={editorClassName(
        "studio-collection-controls",
        styles.controls,
        phoneListing && styles.phoneControls,
      )}
      aria-label={props.label}
    >
      <div
        className={editorClassName(
          "",
          styles.row,
          phoneListing && styles.phoneRow,
        )}
      >
        <StudioSearchField
          label={props.searchLabel}
          placeholder={phoneListing?.placeholder ?? props.searchLabel}
          listing={Boolean(phoneListing)}
          value={props.search}
          wide
          onChange={props.onSearch}
        />
        <details
          ref={filters}
          className={editorClassName(
            "",
            styles.filters,
            phoneListing && styles.phoneDetails,
          )}
          onBlur={(event) => {
            if (
              event.relatedTarget instanceof Element &&
              !event.currentTarget.contains(event.relatedTarget) &&
              // Collapsing on pointer focus moves the next control between
              // press and release, cancelling a tap on Clear or a result.
              (!phoneListing || event.relatedTarget.matches(":focus-visible"))
            )
              event.currentTarget.open = false;
          }}
        >
          <summary
            className={editorClassName(
              "",
              styles.summary,
              phoneListing && styles.phoneFilters,
              props.filterCount > 0 && styles.open,
            )}
          >
            {phoneListing ? (
              <>
                <StudioPhoneIcon name="filters" size={19} />
                Filters
              </>
            ) : (
              props.filterLabel
            )}
            {props.filterCount > 0 ? ` · ${props.filterCount}` : ""}
          </summary>
          <div
            className={editorClassName(
              "",
              phoneListing ? styles.phonePanel : styles.panel,
            )}
          >
            {props.children}
          </div>
        </details>
        {phoneListing ? (
          <StudioCollectionPager
            {...phoneListing.page}
            phone={{
              filtered: props.filtered,
              tools: (
                <>
                  {clear}
                  {props.trailing}
                </>
              ),
            }}
          />
        ) : (
          <>
            {props.trailing}
            {props.filtered && (
              <>
                {props.matchingCount !== undefined && (
                  <span className={editorClassName("", styles.state)}>
                    {props.matchingCount}{" "}
                    {props.matchingCount === 1 ? "match" : "matches"}
                  </span>
                )}
                {clear}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** Unknown totals stay unknown (Chat only provides one page at a time). */
interface CollectionPage {
  label: string;
  offset: number;
  count: number;
  total?: number;
  loading: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

export function StudioCollectionPager(
  props: CollectionPage & {
    phone?: { filtered: boolean; tools: ReactNode };
  },
): ReactElement | null {
  const { phone } = props;
  // No navigation landmark on a single page. Keep the phone controls.
  if (props.offset === 0 && !props.hasNext && !props.loading) {
    if (!phone) return null;
    const total = props.total ?? props.count;
    return (
      <div className={editorClassName("", styles.phonePage)}>
        <span
          aria-live="polite"
          className={editorClassName("", styles.phoneRange)}
        >
          {total}{" "}
          {phone.filtered
            ? total === 1
              ? "match"
              : "matches"
            : total === 1
              ? "entry"
              : "entries"}
        </span>
        {phone.tools}
      </div>
    );
  }
  const range =
    props.count > 0
      ? `${props.offset + 1}–${props.offset + props.count}`
      : "No results on this page";
  // Library phones combine the range and total; Chat may not know the total.
  const ofTotal =
    props.count > 0 && props.total !== undefined ? ` of ${props.total}` : "";
  return (
    <nav
      className={editorClassName(
        "listing-pagination",
        phone ? styles.phonePage : library.pagination,
      )}
      aria-label={props.label}
      aria-busy={props.loading}
    >
      <span
        className={editorClassName(
          "",
          phone ? styles.phoneRange : library.range,
        )}
        aria-live="polite"
      >
        {props.loading ? (
          "Loading…"
        ) : (
          <>
            {range}
            {ofTotal && (
              <span className={editorClassName("", !phone && styles.wideOnly)}>
                {ofTotal}
              </span>
            )}
          </>
        )}
      </span>
      {phone?.tools}
      <span
        className={editorClassName(
          "",
          phone ? styles.phoneArrows : library.pager,
        )}
      >
        <Button
          type="button"
          variant="ghost"
          {...(phone && {
            "aria-label": "Previous",
            xstyle: styles.phoneArrow,
          })}
          disabled={props.loading || props.offset === 0}
          onClick={props.onPrevious}
        >
          {phone ? <StudioPhoneIcon name="back" size={19} /> : "Previous"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          {...(phone && { "aria-label": "Next", xstyle: styles.phoneArrow })}
          disabled={props.loading || !props.hasNext}
          onClick={props.onNext}
        >
          {phone ? <StudioPhoneIcon name="next" size={19} /> : "Next"}
        </Button>
      </span>
    </nav>
  );
}

const SEARCH_DEBOUNCE_MS = 250;

export function StudioCollectionControls(props: {
  kind?: HierarchyKind;
  query: StudioCollectionQuery;
  fields: FieldDescriptor[];
  places?: boolean;
  total: number;
  phonePage?: CollectionPage;
  collectionLabel?: string;
  onChange: (query: StudioCollectionQuery) => void;
  /** Offered only where rows have an excerpt or cover to leave out. */
  density?: RowDensity;
  onDensityChange?: (density: RowDensity) => void;
}): ReactElement {
  const [search, setSearch] = useState(props.query.q);
  const [place, setPlace] = useState(props.query.place ?? "");
  useEffect(() => setPlace(props.query.place ?? ""), [props.query.place]);
  useEffect(() => setSearch(props.query.q), [props.query.q]);
  const onChange = useRef(props.onChange);
  onChange.current = props.onChange;
  const committed = useRef(props.query);
  committed.current = props.query;
  // Filters use the committed query, never an unsettled input value.
  useEffect(() => {
    if (
      search === committed.current.q &&
      place === (committed.current.place ?? "")
    )
      return;
    const timer = window.setTimeout(() => {
      const parsed = studioCollectionQuerySchema.safeParse({
        ...committed.current,
        q: search,
        place: place.trim() || undefined,
        offset: 0,
      });
      if (parsed.success) onChange.current(parsed.data);
    }, SEARCH_DEBOUNCE_MS);
    return (): void => window.clearTimeout(timer);
  }, [search, place]);
  const commit = (change: Record<string, unknown>): void => {
    const parsed = studioCollectionQuerySchema.safeParse({
      ...props.query,
      ...change,
      offset: 0,
    });
    if (parsed.success) props.onChange(parsed.data);
  };
  const statuses = [
    ...new Set(
      [
        ...(props.fields.find((field) => field.name === "status")?.options ??
          []),
        props.query.status,
      ].filter(Boolean),
    ),
  ];
  const filterCount =
    (props.query.visibility === "all" ? 0 : 1) +
    (props.query.status ? 1 : 0) +
    (props.query.place ? 1 : 0);
  const filtered =
    Boolean(props.query.q) ||
    filterCount > 0 ||
    props.query.sort !== "updated-desc";
  const compactToggle = (
    placement: "wide" | "phone" | "page",
  ): ReactElement | null =>
    props.density && props.onDensityChange ? (
      <button
        type="button"
        aria-label="Compact rows"
        aria-pressed={props.density === "compact"}
        className={editorClassName(
          "",
          styles.summary,
          placement === "page" && styles.phoneCompact,
          props.density === "compact" && styles.open,
          placement === "wide" && styles.wideOnly,
          placement === "phone" && styles.phoneOnly,
        )}
        onClick={() =>
          props.onDensityChange?.(
            props.density === "compact" ? "comfortable" : "compact",
          )
        }
      >
        {placement === "page" && <StudioPhoneIcon name="compact" size={17} />}
        Compact
      </button>
    ) : null;
  return (
    <>
      <StudioCollectionBar
        label="Collection search and filters"
        searchLabel="Search title or content"
        search={search}
        onSearch={setSearch}
        filterLabel="Filter and sort"
        {...(props.phonePage && {
          phoneListing: {
            page: props.phonePage,
            placeholder: `Search ${props.collectionLabel?.toLocaleLowerCase() ?? "entries"}`,
          },
        })}
        trailing={compactToggle(props.phonePage ? "page" : "wide")}
        filterCount={filterCount}
        filtered={filtered}
        matchingCount={props.total}
        onClear={() => {
          setSearch("");
          setPlace("");
          props.onChange(
            studioCollectionQuerySchema.parse({
              limit: props.query.limit,
              prefix: props.query.prefix,
              scope: props.query.scope,
              projectId: props.query.projectId,
            }),
          );
        }}
      >
        {!props.phonePage && compactToggle("phone")}
        <label
          className={editorClassName("", props.phonePage && styles.phoneLabel)}
        >
          Visibility
          <NativeSelect
            xstyle={props.phonePage && styles.phoneSelect}
            value={props.query.visibility}
            onChange={(event) => commit({ visibility: event.target.value })}
          >
            <option value="all">All available</option>
            <option value="public">Public</option>
            <option value="shared">Shared</option>
            <option value="restricted">Restricted</option>
          </NativeSelect>
        </label>
        {(props.places === true || props.query.place !== undefined) && (
          <StudioSearchField
            label="Place"
            placeholder="Exact place"
            value={place}
            onChange={setPlace}
          />
        )}
        {statuses.length > 0 && (
          <label
            className={editorClassName(
              "",
              props.phonePage && styles.phoneLabel,
            )}
          >
            Status
            <NativeSelect
              xstyle={props.phonePage && styles.phoneSelect}
              value={props.query.status}
              onChange={(event) => commit({ status: event.target.value })}
            >
              <option value="">All statuses</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {optionLabel(status)}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}
        <label
          className={editorClassName("", props.phonePage && styles.phoneLabel)}
        >
          Sort
          <NativeSelect
            xstyle={props.phonePage && styles.phoneSelect}
            value={props.query.sort}
            onChange={(event) => commit({ sort: event.target.value })}
          >
            <option value="updated-desc">Recently updated</option>
            <option value="updated-asc">Least recently updated</option>
            <option value="created-desc">Newest created</option>
            <option value="created-asc">Oldest created</option>
          </NativeSelect>
        </label>
      </StudioCollectionBar>
      {props.query.projectId === undefined &&
        (props.query.prefix !== null || props.query.scope === "collection") && (
          <div
            role="group"
            aria-label="Search scope"
            className={editorClassName("", styles.scope)}
          >
            <span>Search</span>
            <button
              type="button"
              aria-pressed={props.query.scope === "folder"}
              className={editorClassName("", styles.scopeChoice)}
              onClick={() => commit({ scope: "folder" })}
            >
              This {props.kind ?? "folder"}
            </button>
            <button
              type="button"
              aria-pressed={props.query.scope === "collection"}
              className={editorClassName("", styles.scopeChoice)}
              onClick={() => commit({ scope: "collection" })}
            >
              Whole collection
            </button>
          </div>
        )}
    </>
  );
}

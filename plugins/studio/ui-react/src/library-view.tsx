/** @jsxImportSource react */
import { useState, useLayoutEffect, type ReactElement } from "react";
import { z } from "@brains/utils/zod";
import { boardColumn, historyEntry, tabPlace } from "./tab-places";
import { useQuery } from "@tanstack/react-query";
import { Button, NativeSelect } from "@brains/app-ui-react";
import {
  OperatorViewRenderer,
  OperatorSegmentedButton,
  OperatorSegmentedGroup,
} from "@brains/operator-view-react";
import type { StudioCollectionQuery } from "../../src/collection-query";
import type { LibraryViewMode } from "../../src/library-view-contract";
import { studioKeys } from "./queries";
import type { EntryLifecycle } from "./lifecycle-actions";
import { STUDIO_OPERATOR_COMPONENTS } from "./app-controls";
import {
  boardPresentation,
  calendarPresentation,
  columnSize,
  selectionPage,
  type SelectionPage,
} from "./library-presentations";
import { LibraryEntries } from "./library-entries";
import { StudioStatus } from "./studio-status";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";

export type LibraryMode = "list" | LibraryViewMode;
export function PresentationSwitch({
  mode,
  views,
  onChange,
}: {
  mode: LibraryMode;
  views: NonNullable<EntryLifecycle["libraryViews"]>;
  onChange: (value: LibraryMode) => void;
}): ReactElement {
  return (
    <OperatorSegmentedGroup role="group" aria-label="Library view">
      {(["list", "board", "calendar", "timeline", "map"] as const).map(
        (value) =>
          value !== "list" && !views[value] ? null : (
            <OperatorSegmentedButton
              key={value}
              aria-pressed={value === mode}
              onClick={() => onChange(value)}
            >
              {value.charAt(0).toUpperCase() + value.slice(1)}
            </OperatorSegmentedButton>
          ),
      )}
    </OperatorSegmentedGroup>
  );
}
interface ViewProps {
  workspaceId: string;
  entityType: string;
  query: StudioCollectionQuery;
  mode: LibraryViewMode;
  lifecycle: EntryLifecycle;
  phone: boolean;
  open: (id: string, type: string) => void;
}
const pages = z.record(
  z.string().max(40),
  z.number().int().nonnegative().multipleOf(columnSize),
);
export function LibraryView(props: ViewProps): ReactElement {
  const api = useStudioApi(),
    principal = studioPrincipalId();
  const { workspaceId, entityType, query, mode } = props;
  const entry = historyEntry();
  const key = entry
    ? `library-page:${entry}:${workspaceId}:${mode}`
    : undefined;
  const [offsets, setOffsets] = useState<Record<string, number>>(
    () => tabPlace(key, pages).saved ?? {},
  );
  useLayoutEffect(() => {
    tabPlace(key, pages).save(offsets);
  }, [key, offsets]);
  const data = useQuery({
    queryKey: [
      ...studioKeys.entities(entityType),
      "library-view",
      principal,
      workspaceId,
      query,
      mode,
      offsets,
    ],
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
    queryFn: ({ signal }) => {
      if (!principal || principal !== studioPrincipalId())
        throw new Error("Account changed");
      return selectionPage(
        mode,
        props.lifecycle.states,
        query.status,
        offsets,
        (status, offset) =>
          api.fetchLibraryView(
            entityType,
            { ...query, status: status || query.status, offset },
            workspaceId,
            mode,
            principal,
            signal,
          ),
      );
    },
  });
  if (data.isError || !principal)
    return (
      <StudioStatus
        tone="error"
        placement="section"
        onRetry={() =>
          Object.keys(offsets).length ? setOffsets({}) : void data.refetch()
        }
      >
        Could not load this view. Retry from the first page.
      </StudioStatus>
    );
  // The key includes the principal and the whole selection. Only a refresh
  // of that exact view can keep its controls and keyboard focus mounted.
  if (!data.data)
    return (
      <StudioStatus placement="section" tone="busy">
        Loading entries…
      </StudioStatus>
    );
  if (!data.data.rows.length)
    return (
      <StudioStatus placement="section">
        No entries match this selection.
      </StudioStatus>
    );
  return (
    <Presentation
      {...props}
      page={data.data}
      offsets={offsets}
      changePage={(id, offset) =>
        setOffsets((old) => ({ ...old, [id]: offset }))
      }
    />
  );
}
function Presentation({
  page,
  offsets,
  changePage,
  workspaceId,
  entityType,
  lifecycle,
  open,
  phone,
  mode,
}: ViewProps & {
  page: SelectionPage;
  offsets: Record<string, number>;
  changePage: (id: string, offset: number) => void;
}): ReactElement {
  const { rows, totals } = page;
  const entry = historyEntry();
  const monthPlace = tabPlace(
    entry ? `library-month:${entry}` : undefined,
    z.string().regex(/^\d{4}-\d{2}$/),
  );
  const [selected, setSelected] = useState<string | undefined>(
    monthPlace.saved,
  );
  const controls = {
    renderHead: false,
    components: STUDIO_OPERATOR_COMPONENTS,
    onOpenEntity: (type: string, id: string): void => open(id, type),
    onAction: async (): Promise<never> => {
      throw new Error("Library view is read-only");
    },
  };
  if (mode === "board") {
    const block = boardPresentation(
      entityType,
      lifecycle.states,
      rows,
      totals,
      phone,
    );
    return (
      <section aria-label="Board">
        <h2>By status</h2>
        <OperatorViewRenderer
          {...controls}
          components={{
            ...controls.components,
            compactMatrix: phone && block.columns !== 1,
            matrixColumn: boardColumn(workspaceId),
          }}
          data={{ view: { blocks: [block] } }}
        />
        {lifecycle.states.map(({ id, label }) => {
          const total = totals[id] ?? 0;
          const start = offsets[id] ?? 0;
          const change = (offset: number): void => changePage(id, offset);
          return total > columnSize ? (
            <div key={id} role="group" aria-label={label}>
              {label} · {start + 1}–{Math.min(start + columnSize, total)} of{" "}
              {total}{" "}
              <Button
                type="button"
                variant="ghost"
                disabled={!start}
                onClick={() => change(start - columnSize)}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={start + columnSize >= total}
                onClick={() => change(start + columnSize)}
              >
                Next
              </Button>
            </div>
          ) : null;
        })}
      </section>
    );
  }
  const label = lifecycle.libraryViews?.calendar?.label ?? "Date";
  const { grid, months, undated } = calendarPresentation(
    entityType,
    label,
    rows,
    selected,
  );
  const heading =
    mode === "map" ? "Map" : mode === "timeline" ? "Timeline" : "Calendar";
  return (
    <section aria-label={heading}>
      <h2>{mode === "map" ? "Locations" : label}</h2>
      {page.total > columnSize && (
        <div role="group" aria-label={`${heading} entries`}>
          Entries {page.offset + 1}–{page.offset + rows.length} of {page.total}{" "}
          <Button
            type="button"
            variant="ghost"
            disabled={!page.offset}
            onClick={() => changePage("", page.offset - columnSize)}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={page.next === null}
            onClick={() => changePage("", page.next ?? 0)}
          >
            Next
          </Button>
          <p>
            {mode === "calendar"
              ? "Months and undated entries are shown for this page."
              : `${heading} shows only entries on this page.`}
          </p>
        </div>
      )}
      {mode !== "calendar" ? (
        <LibraryEntries
          rows={rows}
          mode={mode}
          label={label}
          open={(id) => open(id, entityType)}
        />
      ) : (
        <>
          {months.length > 0 && (
            <>
              <label>
                Month{" "}
                <NativeSelect
                  aria-label="Month"
                  value={grid.month}
                  onChange={(e) => {
                    const month = e.currentTarget.value;
                    monthPlace.save(month);
                    setSelected(month);
                  }}
                >
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {new Intl.DateTimeFormat("en-GB", {
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      }).format(new Date(m + "-01T00:00:00Z"))}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <p>
                {grid.items.length} this month ·{" "}
                {rows.length - undated.length - grid.items.length} in other
                months
              </p>
              <OperatorViewRenderer
                key={grid.month}
                {...controls}
                data={{ view: { blocks: [grid] } }}
              />
            </>
          )}
          {undated.length > 0 && (
            <>
              <h3>
                No {label.toLowerCase()} · {undated.length}
              </h3>
              {undated.map((r) => (
                <div key={r.id} data-row-id={r.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => open(r.id, entityType)}
                  >
                    {r.title}
                  </Button>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}

/** @jsxImportSource react */
import { rendererLayoutStyles as rendererLayout } from "./operator-renderer-layout.styles";
import * as stylex from "@stylexjs/stylex";
import type {
  RuntimeOperatorActionControl,
  RuntimeOperatorLaunchIntent,
  RuntimeStudioOperatorPanelBlock,
} from "@brains/sdk/internal/service-runtime";
import { useContext, useState, type ReactElement } from "react";
import { OperatorRendererHostContext } from "./operator-view-host";
import { OperatorLink } from "./operator-view-links";
import {
  actionFailureMessage,
  presentedActionResult,
} from "./operator-action-result";
import {
  ListItems,
  dropActions,
  type RuntimeListItem,
} from "./operator-view-list";

/** How many a column holds: what it says, else what it shows. */
function held(cell: {
  count?: number | undefined;
  items: readonly unknown[];
}): number {
  return cell.count ?? cell.items.length;
}

export function MatrixBlock(props: {
  block: Extract<RuntimeStudioOperatorPanelBlock, { type: "matrix" }>;
  onAction: (action: RuntimeOperatorActionControl) => Promise<unknown>;
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
  /** The open card when this matrix is a detail master. */
  openId?: string | undefined;
}): ReactElement {
  const host = useContext(OperatorRendererHostContext);
  const [dragging, setDragging] = useState<RuntimeListItem | null>(null);
  const [failure, setFailure] = useState("");
  const compact = host.components.compactMatrix === true;
  const { cells } = props.block;
  const { matrixColumn } = host.components;
  const [filter, setFilter] = useState<string | null>(
    matrixColumn?.saved ?? null,
  );
  const filterable = compact && cells.length > 1;
  const selected =
    filterable && cells.some((cell) => cell.id === filter) ? filter : null;
  // Beside an open card there is room for one column of cards, not four.
  const columns =
    compact || props.openId !== undefined ? 1 : (props.block.columns ?? 2);
  const drop = async (action: RuntimeOperatorActionControl): Promise<void> => {
    setFailure("");
    try {
      const presented = presentedActionResult(
        action,
        await props.onAction(action),
      );
      if (presented) host.onDetachedActionResult?.(presented);
    } catch (error) {
      setFailure(actionFailureMessage(error));
    }
  };
  return (
    <div {...stylex.props(rendererLayout.matrixFrame)}>
      {filterable && (
        <div
          role="group"
          aria-label="Filter by column"
          {...stylex.props(rendererLayout.cellFilters)}
        >
          {[
            {
              id: null,
              label: "All",
              count: cells.reduce((total, cell) => total + held(cell), 0),
            },
            ...cells.map((cell) => ({
              id: cell.id,
              label: cell.label,
              count: held(cell),
            })),
          ].map(({ id, label, count }) => (
            <button
              key={id === null ? "all" : `cell:${id}`}
              type="button"
              aria-pressed={selected === id}
              onClick={() => {
                setFilter(id);
                matrixColumn?.save(id);
              }}
              {...stylex.props(rendererLayout.cellFilter)}
            >
              <span>{label}</span>
              <span {...stylex.props(rendererLayout.filterCount)}>{count}</span>
            </button>
          ))}
        </div>
      )}
      <div
        {...stylex.props(
          rendererLayout.matrix,
          compact && rendererLayout.compactMatrix,
        )}
        data-columns={columns}
      >
        {failure && (
          <p {...stylex.props(rendererLayout.error)} role="alert">
            {failure}
          </p>
        )}
        {cells.map((cell) => {
          const action = dragging
            ? dropActions(dragging).find(
                (candidate) => candidate.dropTarget === cell.id,
              )
            : undefined;
          return (
            <section
              {...stylex.props(
                rendererLayout.cell,
                compact && rendererLayout.compactCell,
                action && rendererLayout.dropAllowed,
              )}
              key={cell.id}
              hidden={selected !== null && cell.id !== selected}
              data-tone={cell.tone ?? "neutral"}
              data-matrix-cell=""
              data-drop={action ? "allowed" : undefined}
              onDragOver={
                action ? (event): void => event.preventDefault() : undefined
              }
              onDrop={
                action
                  ? (event): void => {
                      event.preventDefault();
                      setDragging(null);
                      void drop(action);
                    }
                  : undefined
              }
            >
              <h3
                {...stylex.props(
                  rendererLayout.caption,
                  compact && rendererLayout.compactCaption,
                )}
              >
                {cell.label}
                {/* The filters above the columns count them already. */}
                {cell.count !== undefined && !filterable && (
                  <span {...stylex.props(rendererLayout.cellCount)}>
                    {" "}
                    {cell.count}
                  </span>
                )}
              </h3>
              {cell.items.length === 0 ? (
                <p
                  {...stylex.props(
                    rendererLayout.empty,
                    rendererLayout.cellEmpty,
                  )}
                >
                  {cell.empty}
                </p>
              ) : (
                <ListItems
                  items={cell.items}
                  card
                  onAction={props.onAction}
                  onOpenEntity={props.onOpenEntity}
                  onLaunch={props.onLaunch}
                  openId={props.openId}
                  drag={{
                    start: setDragging,
                    end: (): void => setDragging(null),
                  }}
                />
              )}
              {cell.more && (
                <p {...stylex.props(rendererLayout.cellMore)}>
                  <OperatorLink
                    target={cell.more.target}
                    emphasis="quiet"
                    onOpenEntity={props.onOpenEntity}
                    onLaunch={props.onLaunch}
                  >
                    {cell.more.label}
                  </OperatorLink>
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

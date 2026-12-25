/** @jsxImportSource react */
import { rendererLayoutStyles as rendererLayout } from "./operator-renderer-layout.styles";
import * as stylex from "@stylexjs/stylex";
import { workspaceStyles as workspace } from "./operator-workspace.styles";
import type {
  RuntimeOperatorActionControl,
  RuntimeOperatorLaunchIntent,
  RuntimeOperatorLinkTarget,
  RuntimeStudioWorkspaceData,
} from "@brains/sdk/internal/service-runtime";
import { useEffect, useRef, useState, type ReactElement } from "react";
import {
  CSS_COMPONENTS,
  ChangeQueryContext,
  OperatorRendererHostContext,
} from "./operator-view-host";
import type {
  OperatorOpenDetail,
  OperatorViewQuery,
  OperatorViewComponents,
  PresentedActionResult,
} from "./operator-view-host";
import { ActionResult } from "./operator-action-result";
import { OperatorActionButton } from "./operator-view-actions";
import { StatsBlock } from "./operator-view-blocks";
import { ViewBlock, blockSpan } from "./operator-view-panels";

export interface OperatorViewRendererProps {
  data: RuntimeStudioWorkspaceData;
  onAction: (action: RuntimeOperatorActionControl) => Promise<unknown>;
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch?: ((launch: RuntimeOperatorLaunchIntent) => void) | undefined;
  /**
   * Where a launch action sends the browser; without one, the page itself
   * goes there, as a consent flow expects.
   */
  onExternalLaunch?: ((url: string) => void) | undefined;
  query?: OperatorViewQuery | undefined;
  onQueryChange?: ((query: OperatorViewQuery) => void) | undefined;
  resolveLink?:
    ((target: RuntimeOperatorLinkTarget) => string | undefined) | undefined;
  renderAllTabs?: boolean | undefined;
  /** Host-owned controls; Dashboard keeps the CSS defaults, Studio supplies app controls. */
  components?: OperatorViewComponents | undefined;
  /** When false the host owns both the page heading and the main landmark. */
  renderHead?: boolean | undefined;
  /** Told when an item's detail opens and closes, to carry its way back. */
  onDetailChange?: ((detail: OperatorOpenDetail | null) => void) | undefined;
}

export function OperatorViewRenderer(
  props: OperatorViewRendererProps,
): ReactElement {
  const [actionReceipt, setActionReceipt] =
    useState<PresentedActionResult | null>(null);
  // An open item is a screen of its own on a narrow screen: the blocks around
  // it (filters, counts, a pager) step aside until it closes.
  const [itemOpen, setItemOpen] = useState(false);
  const { title, blocks } = props.data.view;
  // Leading stats are the workspace's totals, so they belong beside the title
  // rather than in the body as one more card.
  const [lead] = blocks;
  const totals =
    props.renderHead !== false &&
    props.renderAllTabs !== true &&
    lead?.type === "stats"
      ? lead
      : null;
  const bodyBlocks = totals ? blocks.slice(1) : blocks;
  const components = props.components ?? CSS_COMPONENTS;
  const receipt = useRef<HTMLElement>(null);
  useEffect(() => {
    if (actionReceipt && components.persistButtonResults)
      receipt.current?.scrollIntoView({ block: "nearest" });
  }, [actionReceipt, components.persistButtonResults]);
  const Frame = props.renderHead === false ? "div" : "main";
  const frame = stylex.props(
    workspace.frame,
    props.renderHead === false && workspace.embedded,
  );
  const sections = stylex.props(
    workspace.sections,
    components.density === "comfortable" && workspace.comfortableSections,
  );
  const { kicker, description, status, primaryAction } = props.data.view;
  const { onQueryChange } = props;
  const query = props.query ?? {};
  // A query link sets its keys and takes out the ones it clears.
  const changeQuery = onQueryChange
    ? (changes: Readonly<Record<string, string | null>>): void =>
        onQueryChange(
          Object.fromEntries([
            ...Object.entries(query).filter(([key]) => !(key in changes)),
            ...Object.entries(changes).flatMap(([key, value]) =>
              value === null ? [] : [[key, value]],
            ),
          ]),
        )
    : null;
  const hasHead =
    Boolean(title) ||
    Boolean(kicker) ||
    Boolean(description) ||
    totals !== null ||
    status !== undefined ||
    primaryAction !== undefined;

  return (
    <OperatorRendererHostContext.Provider
      value={{
        resolveLink: props.resolveLink,
        onExternalLaunch: props.onExternalLaunch,
        onDetachedActionResult: setActionReceipt,
        onDetailChange: props.onDetailChange,
        onItemOpen: setItemOpen,
        renderAllTabs: props.renderAllTabs === true,
        components,
      }}
    >
      <ChangeQueryContext.Provider value={changeQuery}>
        <Frame
          {...frame}
          data-operator-view=""
          data-control-engine={components.engine}
        >
          {props.renderHead !== false && hasHead && (
            <header {...stylex.props(rendererLayout.head)}>
              <div {...stylex.props(rendererLayout.copy)}>
                {kicker && (
                  <span {...stylex.props(rendererLayout.kicker)}>{kicker}</span>
                )}
                <h2 {...stylex.props(rendererLayout.title)}>{title}</h2>
                {description && (
                  <p {...stylex.props(rendererLayout.description)}>
                    {description}
                  </p>
                )}
              </div>
              <div {...stylex.props(rendererLayout.standing)}>
                {status && (
                  <strong
                    {...stylex.props(rendererLayout.status)}
                    data-tone={status.tone ?? "neutral"}
                  >
                    {status.label}
                    {status.detail && (
                      <small {...stylex.props(rendererLayout.statusDetail)}>
                        {status.detail}
                      </small>
                    )}
                  </strong>
                )}
                {totals && <StatsBlock block={totals} placement="head" />}
                {primaryAction && (
                  <OperatorActionButton
                    action={primaryAction}
                    primary
                    onAction={props.onAction}
                  />
                )}
              </div>
            </header>
          )}
          <div {...sections} data-operator-blocks="">
            {actionReceipt && (
              <section
                {...stylex.props(workspace.section, workspace.wide)}
                ref={receipt}
                data-block="action"
                role={components.persistButtonResults ? "status" : undefined}
                data-span="wide"
              >
                <ActionResult
                  result={actionReceipt}
                  onDismiss={() => setActionReceipt(null)}
                />
              </section>
            )}
            {bodyBlocks.map((block, index) => (
              <section
                {...stylex.props(
                  workspace.section,
                  blockSpan(block.type) === "wide" && workspace.wide,
                  block.type === "query" && workspace.query,
                  itemOpen && !holdsItem(block) && workspace.besideOpenItem,
                )}
                key={block.id ?? `${block.type}:${index}`}
                data-block={block.type}
                {...(itemOpen && !holdsItem(block)
                  ? { "data-beside-open-item": "" }
                  : {})}
                data-span={blockSpan(block.type)}
              >
                <ViewBlock
                  block={block}
                  onAction={props.onAction}
                  onOpenEntity={props.onOpenEntity}
                  onLaunch={props.onLaunch ?? ((): void => {})}
                  query={props.query ?? {}}
                  onQueryChange={props.onQueryChange ?? ((): void => {})}
                />
              </section>
            ))}
          </div>
        </Frame>
      </ChangeQueryContext.Provider>
    </OperatorRendererHostContext.Provider>
  );
}

/** Whether a block holds a list whose items open: itself, or a tab's. */
function holdsItem(
  block: RuntimeStudioWorkspaceData["view"]["blocks"][number],
): boolean {
  if (block.type === "detail") return true;
  return (
    block.type === "tabs" &&
    block.tabs.some((tab) =>
      tab.blocks.some((inner) => inner.type === "detail"),
    )
  );
}

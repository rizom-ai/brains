import type {
  OperatorStatsBlock,
  OperatorKeyValuesBlock,
  OperatorNoticeBlock,
  OperatorGroupBlock,
  OperatorFlowBlock,
  OperatorMeterBlock,
  OperatorProgressBlock,
  OperatorSeriesBlock,
} from "./operator-display-blocks";
import type {
  OperatorLaunchIntent,
  OperatorLaunchLinkTarget,
  OperatorDetailLinkTarget,
  OperatorQueryLinkTarget,
  OperatorLinkTarget,
  OperatorLinksBlock,
} from "./operator-link-contract";
import type { OperatorSpatialBlock } from "./operator-spatial-contract";
import type {
  OperatorListItem,
  OperatorListBlock,
  OperatorTableRow,
  OperatorTableBlock,
  OperatorMatrixCell,
  OperatorMatrixBlock,
} from "./operator-view-contract";

export type DashboardOperatorLaunchIntent = Exclude<
  OperatorLaunchIntent,
  {
    readonly target:
      | "inbox-open-entity"
      | "create-entry"
      | "inbox-capture-note"
      | "inbox-track-action-item"
      | "inbox-discuss-in-chat"
      | "ask-in-chat";
  }
>;

export type DashboardOperatorLinkTarget =
  | Exclude<
      OperatorLinkTarget,
      | OperatorLaunchLinkTarget
      | OperatorDetailLinkTarget
      | OperatorQueryLinkTarget
    >
  | { readonly launch: DashboardOperatorLaunchIntent };

export interface DashboardOperatorLinkItem {
  readonly label: string;
  readonly target: DashboardOperatorLinkTarget;
}

export interface DashboardOperatorLinksBlock extends Omit<
  OperatorLinksBlock,
  "items"
> {
  readonly items: readonly DashboardOperatorLinkItem[];
}

export interface DashboardOperatorListItem extends Omit<
  OperatorListItem<never>,
  "actions" | "actionsLabel" | "link" | "links" | "picture"
> {
  readonly link?: DashboardOperatorLinkTarget | undefined;
  readonly links?: readonly DashboardOperatorLinkItem[] | undefined;
}

export interface DashboardOperatorListBlock extends Omit<
  OperatorListBlock<never>,
  "items"
> {
  readonly items: readonly DashboardOperatorListItem[];
}

export interface DashboardOperatorTableRow extends Omit<
  OperatorTableRow<never>,
  "actions" | "link"
> {
  readonly link?: DashboardOperatorLinkTarget | undefined;
}

export interface DashboardOperatorTableBlock extends Omit<
  OperatorTableBlock<never>,
  "rows"
> {
  readonly rows: readonly DashboardOperatorTableRow[];
}

export interface DashboardOperatorMatrixCell extends Omit<
  OperatorMatrixCell<never>,
  "items" | "more"
> {
  readonly items: readonly DashboardOperatorListItem[];
}

export interface DashboardOperatorMatrixBlock extends Omit<
  OperatorMatrixBlock<never>,
  "cells"
> {
  readonly cells: readonly DashboardOperatorMatrixCell[];
}

export type DashboardOperatorPanelBlock =
  | OperatorStatsBlock
  | OperatorKeyValuesBlock
  | OperatorNoticeBlock
  | OperatorGroupBlock
  | OperatorFlowBlock
  | OperatorMeterBlock
  | OperatorProgressBlock
  | OperatorSeriesBlock
  | DashboardOperatorLinksBlock
  | DashboardOperatorListBlock
  | DashboardOperatorTableBlock
  | DashboardOperatorMatrixBlock
  | OperatorSpatialBlock;

export interface DashboardOperatorTabsBlock {
  readonly type: "tabs";
  readonly id: string;
  readonly label: string;
  readonly defaultTab: string;
  readonly tabs: readonly {
    readonly id: string;
    readonly label: string;
    readonly count?: number | undefined;
    readonly blocks: readonly DashboardOperatorPanelBlock[];
  }[];
}

export type DashboardOperatorViewBlock =
  DashboardOperatorPanelBlock | DashboardOperatorTabsBlock;

export interface DashboardOperatorView {
  readonly title?: string | undefined;
  readonly blocks: readonly DashboardOperatorViewBlock[];
}

export interface DashboardDigest {
  readonly items: readonly {
    readonly label: string;
    readonly value: string;
    readonly tone?: "good" | "warn" | undefined;
  }[];
  readonly attention?: number | undefined;
  /**
   * The Inbox source that holds what `attention` counts. Whoever has those
   * items in their Inbox sees them counted there, not a second time here.
   */
  readonly attentionInInbox?: string | undefined;
}

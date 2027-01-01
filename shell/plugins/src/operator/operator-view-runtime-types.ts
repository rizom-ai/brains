import type { JsonValue } from "@brains/contracts";
import type { OperatorFieldControl } from "./operator-field-contract";
import type {
  OperatorKeyValueItem,
  OperatorKeyValuesBlock,
  OperatorMeterBlock,
  OperatorMeterItem,
  OperatorNoticeBlock,
  OperatorWebpageBlock,
  OperatorProgressBlock,
  OperatorSeriesBlock,
  OperatorSeriesPoint,
  OperatorTimelineBlock,
  OperatorTimelineItem,
  OperatorStatItem,
  OperatorStatsBlock,
  OperatorTextBlock,
} from "./operator-display-blocks";
import type { OperatorScalar, OperatorTone } from "./operator-view-bounds";

// The renderer's names for the contract's types. A plugin authors an
// OperatorStatsBlock and studio renders a RuntimeOperatorStatsBlock; they
// were two hand-written interfaces that happened to agree, and are now one.
export type RuntimeOperatorScalar = OperatorScalar;
export type RuntimeOperatorTone = OperatorTone;

export type RuntimeOperatorLaunchIntent =
  | { readonly target: "account-settings" }
  /** Opens a shared connection's form under Connections. */
  | { readonly target: "connection"; readonly id: string }
  | { readonly target: "invitations" }
  | {
      readonly target: "admin-peer-invite";
      readonly peerId: string;
      readonly displayName: string;
    }
  | { readonly target: "inbox" }
  | {
      readonly target: "inbox";
      readonly source: "mail";
      readonly filter?:
        "high-priority" | "needs-reply" | "unclassified" | undefined;
    }
  | { readonly target: "publishing" }
  | { readonly target: "create-entry"; readonly entityType: string }
  | { readonly target: "site" }
  | { readonly target: "traffic" }
  | { readonly target: "board"; readonly project?: string | undefined }
  | { readonly target: "project"; readonly value: string }
  | { readonly target: "opportunity-project"; readonly id: string }
  /** Opens Memory, on a channel's entries and one of them when named. */
  | {
      readonly target: "memory";
      readonly channel?: string | undefined;
      readonly selected?: string | undefined;
    }
  | {
      readonly target: "inbox-open-entity";
      readonly entityType: string;
      readonly entityId: string;
    }
  | {
      readonly target: "inbox-capture-note";
      readonly title: string;
      readonly summary?: string | undefined;
      readonly entityType: string;
      readonly entityId: string;
    }
  /** Opens the Board to track an Inbox item as a card. */
  | {
      readonly target: "inbox-track-action-item";
      readonly sourceId: string;
      readonly title: string;
      readonly summary?: string | undefined;
      readonly entityType: string;
      readonly entityId: string;
    }
  | {
      readonly target: "inbox-discuss-in-chat";
      readonly sourceId: string;
      readonly itemId: string;
      readonly label: string;
    }
  /** Opens Chat with a question in the composer, for the person to send. */
  | { readonly target: "ask-in-chat"; readonly question: string };

export type RuntimeOperatorLinkTarget =
  | { readonly kind: "external"; readonly href: string }
  | {
      readonly kind: "entity";
      readonly entityType: string;
      readonly id: string;
    }
  | {
      readonly kind: "launch";
      readonly launch: RuntimeOperatorLaunchIntent;
    }
  /**
   * Opens a row of the enclosing detail block's master. The enclosing block is
   * known lexically, so the target names no block and cannot dangle across the
   * view.
   */
  | {
      readonly kind: "detail";
      readonly itemId: string;
    }
  /** Sets keys of the workspace's own query, or takes them out when null. */
  | {
      readonly kind: "query";
      readonly query: Readonly<Record<string, string | null>>;
    };

export type RuntimeOperatorStatItem = OperatorStatItem;
export type RuntimeOperatorStatsBlock = OperatorStatsBlock;
export type RuntimeOperatorKeyValueItem = OperatorKeyValueItem;
export type RuntimeOperatorKeyValuesBlock = OperatorKeyValuesBlock;
export type RuntimeOperatorNoticeBlock = OperatorNoticeBlock;
export type RuntimeOperatorWebpageBlock = OperatorWebpageBlock;
export type RuntimeOperatorTextBlock = OperatorTextBlock;

export interface RuntimeOperatorGroupItem {
  readonly id: string;
  readonly label: string;
  readonly value?: RuntimeOperatorScalar | undefined;
  readonly description?: string | undefined;
  readonly tone?: RuntimeOperatorTone | undefined;
}

export interface RuntimeOperatorGroupBlock {
  readonly type: "group";
  readonly id: string;
  readonly label: string;
  readonly items: readonly RuntimeOperatorGroupItem[];
}

export interface RuntimeOperatorFlowStep {
  readonly id: string;
  readonly label: string;
  readonly status: "idle" | "active" | "complete" | "failed";
  readonly detail?: string | undefined;
}

export interface RuntimeOperatorFlowBlock {
  readonly type: "flow";
  readonly id: string;
  readonly label: string;
  readonly direction?: "forward" | "bidirectional" | undefined;
  readonly steps: readonly RuntimeOperatorFlowStep[];
}

export type RuntimeOperatorMeterItem = OperatorMeterItem;
export type RuntimeOperatorMeterBlock = OperatorMeterBlock;
export type RuntimeOperatorProgressBlock = OperatorProgressBlock;
export type RuntimeOperatorSeriesPoint = OperatorSeriesPoint;
export type RuntimeOperatorSeriesBlock = OperatorSeriesBlock;
export type RuntimeOperatorTimelineItem = OperatorTimelineItem;
export type RuntimeOperatorTimelineBlock = OperatorTimelineBlock;
export interface RuntimeOperatorMonthItem {
  readonly id: string;
  readonly day: string;
  readonly title: string;
  readonly time?: string | undefined;
  readonly label?: string | undefined;
  readonly tone?: RuntimeOperatorTone | undefined;
  readonly link?: RuntimeOperatorLinkTarget | undefined;
  readonly target?: string | undefined;
}
export interface RuntimeOperatorMonthBlock {
  readonly type: "month";
  readonly id: string;
  readonly label: string;
  readonly month: string;
  readonly today?: string | undefined;
  readonly chosen?: string | undefined;
  readonly items: readonly RuntimeOperatorMonthItem[];
}

export interface RuntimeOperatorQueryOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number | undefined;
}

export interface RuntimeOperatorQueryControl {
  readonly key: string;
  readonly label: string;
  readonly value?: string | undefined;
  readonly allLabel?: string | undefined;
  readonly allFirst?: boolean | undefined;
  readonly options: readonly RuntimeOperatorQueryOption[];
}

export interface RuntimeOperatorQuerySearch {
  readonly key: string;
  readonly label: string;
  readonly value?: string | undefined;
  readonly placeholder?: string | undefined;
}

export interface RuntimeOperatorQueryDefinition {
  readonly search?: RuntimeOperatorQuerySearch | undefined;
  readonly controls: readonly RuntimeOperatorQueryControl[];
  readonly pagination?:
    | {
        readonly offset: number;
        readonly limit: number;
        readonly total: number;
        readonly label?: string | undefined;
      }
    | undefined;
}

export interface RuntimeOperatorQueryBlock extends RuntimeOperatorQueryDefinition {
  readonly type: "query";
  readonly id: string;
}

export interface RuntimeOperatorLinkItem {
  readonly label: string;
  readonly target: RuntimeOperatorLinkTarget;
}

export interface RuntimeOperatorLinksBlock {
  readonly type: "links";
  readonly id?: string | undefined;
  readonly items: readonly RuntimeOperatorLinkItem[];
}

export interface RuntimeOperatorBadge {
  readonly label: string;
  readonly tone?: RuntimeOperatorTone | undefined;
}

export interface RuntimeOperatorListItem {
  readonly id: string;
  readonly title: string;
  readonly description?: string | undefined;
  readonly metadata?: readonly string[] | undefined;
  readonly at?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly count?: number | undefined;
  readonly badges?: readonly RuntimeOperatorBadge[] | undefined;
  readonly filterValues?: readonly string[] | undefined;
  readonly links?: readonly RuntimeOperatorLinkItem[] | undefined;
  readonly tone?: RuntimeOperatorTone | undefined;
  readonly link?: RuntimeOperatorLinkTarget | undefined;
}

export interface RuntimeOperatorListFilterOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number | undefined;
  readonly emphasis?: "gap" | undefined;
}

export interface RuntimeOperatorListFilter {
  readonly label: string;
  readonly defaultValue: string;
  readonly allValue?: string | undefined;
  readonly options: readonly RuntimeOperatorListFilterOption[];
}

export interface RuntimeOperatorListBlock {
  readonly type: "list";
  readonly id: string;
  readonly empty: string;
  readonly presentation?:
    | "standard"
    | "editorial"
    | "attention"
    | "activity"
    | "log"
    | "ranked"
    | "chips"
    | "gallery"
    | undefined;
  readonly unit?: string | undefined;
  readonly filter?: RuntimeOperatorListFilter | undefined;
  readonly items: readonly RuntimeOperatorListItem[];
}

export interface RuntimeOperatorTableColumn {
  readonly key: string;
  readonly label: string;
  readonly align?: "start" | "center" | "end" | undefined;
}

export interface RuntimeOperatorTableFilter {
  readonly key: string;
  readonly label: string;
  readonly values: readonly RuntimeOperatorScalar[];
}

export interface RuntimeOperatorTableCompactRow {
  readonly title: string;
  readonly description?: string | undefined;
  readonly metadata?: readonly string[] | undefined;
  readonly badges?: readonly RuntimeOperatorBadge[] | undefined;
  readonly count?: number | undefined;
  readonly tone?: RuntimeOperatorTone | undefined;
}

export interface RuntimeOperatorTableRow {
  readonly id: string;
  readonly cells: Readonly<
    Record<string, RuntimeOperatorScalar | readonly string[]>
  >;
  readonly link?: RuntimeOperatorLinkTarget | undefined;
}

export interface RuntimeOperatorTableBlock {
  readonly type: "table";
  readonly id: string;
  readonly empty: string;
  readonly filters?: readonly RuntimeOperatorTableFilter[] | undefined;
  readonly columns: readonly RuntimeOperatorTableColumn[];
  readonly rows: readonly RuntimeOperatorTableRow[];
}

export interface RuntimeOperatorMatrixCell<
  TItem extends RuntimeOperatorListItem = RuntimeOperatorListItem,
> {
  readonly id: string;
  readonly label: string;
  readonly tone?: RuntimeOperatorTone | undefined;
  readonly count?: number | undefined;
  readonly empty: string;
  readonly items: readonly TItem[];
  readonly more?:
    | { readonly label: string; readonly target: RuntimeOperatorLinkTarget }
    | undefined;
}

export interface RuntimeOperatorMatrixBlock<
  TItem extends RuntimeOperatorListItem = RuntimeOperatorListItem,
> {
  readonly type: "matrix";
  readonly id: string;
  readonly columns?: 1 | 2 | 3 | 4 | undefined;
  readonly cells: readonly RuntimeOperatorMatrixCell<TItem>[];
}

export interface RuntimeOperatorSpatialLegendItem {
  readonly label: string;
  readonly tone?: RuntimeOperatorTone | undefined;
}

export interface RuntimeOperatorSpatialRelationship {
  readonly sourceId: string;
  readonly targetId: string;
  readonly label?: string | undefined;
  readonly tone?: RuntimeOperatorTone | undefined;
}

export interface RuntimeOperatorCartesianPoint {
  readonly id: string;
  readonly label: string;
  readonly category: string;
  readonly x: number;
  readonly y: number;
  readonly zoneId?: string | undefined;
  readonly tone?: RuntimeOperatorTone | undefined;
  readonly details?: readonly string[] | undefined;
}

export interface RuntimeOperatorCartesianZone {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly memberIds: readonly string[];
}

export interface RuntimeOperatorCartesianSpatialBlock {
  readonly type: "spatial";
  readonly layout: "cartesian";
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly points: readonly RuntimeOperatorCartesianPoint[];
  readonly zones: readonly RuntimeOperatorCartesianZone[];
  readonly relationships?:
    readonly RuntimeOperatorSpatialRelationship[] | undefined;
  readonly legend: readonly RuntimeOperatorSpatialLegendItem[];
}

export interface RuntimeOperatorRadialPoint {
  readonly id: string;
  readonly label: string;
  readonly kind: string;
  readonly status: string;
  readonly tags?: readonly string[] | undefined;
  readonly distance: number;
  readonly bearing: number;
  readonly relatedIds?: readonly string[] | undefined;
  readonly tone?: RuntimeOperatorTone | undefined;
  readonly details?: readonly string[] | undefined;
}

export interface RuntimeOperatorSpatialCluster {
  readonly id: string;
  readonly label: string;
  readonly memberIds: readonly string[];
}

export interface RuntimeOperatorRadialStratum {
  readonly id: string;
  readonly label: string;
  readonly maxDistance: number;
}

export interface RuntimeOperatorRadialSpatialBlock {
  readonly type: "spatial";
  readonly layout: "radial";
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly centerLabel: string;
  readonly centerKind: "identity" | "centroid";
  readonly points: readonly RuntimeOperatorRadialPoint[];
  readonly clusters?: readonly RuntimeOperatorSpatialCluster[] | undefined;
  readonly relationships?:
    readonly RuntimeOperatorSpatialRelationship[] | undefined;
  readonly strata: readonly RuntimeOperatorRadialStratum[];
  readonly legend: readonly RuntimeOperatorSpatialLegendItem[];
}

export type RuntimeOperatorSpatialBlock =
  RuntimeOperatorCartesianSpatialBlock | RuntimeOperatorRadialSpatialBlock;

export type RuntimeDashboardOperatorPanelBlock =
  | RuntimeOperatorStatsBlock
  | RuntimeOperatorKeyValuesBlock
  | RuntimeOperatorNoticeBlock
  | RuntimeOperatorGroupBlock
  | RuntimeOperatorFlowBlock
  | RuntimeOperatorMeterBlock
  | RuntimeOperatorProgressBlock
  | RuntimeOperatorSeriesBlock
  | RuntimeOperatorLinksBlock
  | RuntimeOperatorListBlock
  | RuntimeOperatorTableBlock
  | RuntimeOperatorMatrixBlock
  | RuntimeOperatorSpatialBlock;

export interface RuntimeDashboardOperatorTabsBlock {
  readonly type: "tabs";
  readonly id: string;
  readonly label: string;
  readonly defaultTab: string;
  readonly tabs: readonly {
    readonly id: string;
    readonly label: string;
    readonly count?: number | undefined;
    readonly blocks: readonly RuntimeDashboardOperatorPanelBlock[];
  }[];
}

export type RuntimeDashboardOperatorBlock =
  RuntimeDashboardOperatorPanelBlock | RuntimeDashboardOperatorTabsBlock;

export interface RuntimeDashboardOperatorView {
  readonly title?: string | undefined;
  readonly blocks: readonly RuntimeDashboardOperatorBlock[];
}

export interface RuntimePreparedConfirmation {
  readonly kind: "prepared-confirmation";
  readonly token: string;
  readonly summary: string;
  readonly expiresAt: string;
}

/**
 * A launch action's answer: where the host sends the operator's browser. The
 * runtime checked it against the action's declared https origins.
 */
export interface RuntimeWorkspaceLaunch {
  readonly kind: "launch";
  readonly url: string;
}

export interface RuntimeWorkspaceActionFormField {
  readonly name: string;
  readonly label: string;
  readonly hint?: string | undefined;
  readonly control: OperatorFieldControl;
  readonly required: boolean;
  readonly secret?: boolean | undefined;
  readonly options?:
    readonly { readonly value: string; readonly label: string }[] | undefined;
  readonly labelBy?:
    | {
        readonly field: string;
        readonly values: readonly {
          readonly value: string;
          readonly label: string;
        }[];
      }
    | undefined;
}

export interface RuntimeWorkspaceActionForm {
  readonly presentation?: "inline" | "disclosure" | "in-place" | undefined;
  readonly submitLabel?: string | undefined;
  readonly fields: readonly RuntimeWorkspaceActionFormField[];
}

export interface RuntimeWorkspaceActionResultField {
  readonly name: string;
  readonly label: string;
  readonly copyable?: boolean | undefined;
  readonly sensitive?: boolean | undefined;
}

export interface RuntimeWorkspaceActionResult {
  readonly title: string;
  readonly fields: readonly RuntimeWorkspaceActionResultField[];
}

export interface RuntimeOperatorActionControl {
  readonly actionId: string;
  readonly capabilityId?: string | undefined;
  readonly label: string;
  readonly input: JsonValue;
  readonly form?: RuntimeWorkspaceActionForm | undefined;
  readonly result?: RuntimeWorkspaceActionResult | undefined;
  readonly disabled?: boolean | undefined;
  readonly confirmation?:
    | { readonly kind: "static"; readonly message: string }
    | { readonly kind: "prepared" }
    | undefined;
  /** Matrix cards only: dropping the card on this cell runs the action. */
  readonly dropTarget?: string | undefined;
  /** The action answers with a destination the host sends the browser to. */
  readonly launch?: true | undefined;
  /** The action destroys or revokes something; drawn as a danger button. */
  readonly destructive?: true | undefined;
  /** Host-only action transport state; never accepted from an author view. */
  readonly invocation?:
    | { readonly mode: "prepare" }
    | { readonly mode: "execute"; readonly token: string }
    | undefined;
}

/** A picture the brain serves, by its path, and what it shows. */
export interface RuntimeOperatorPicture {
  readonly src: string;
  readonly alt: string;
}

export interface RuntimeStudioOperatorListItem extends RuntimeOperatorListItem {
  readonly picture?: RuntimeOperatorPicture | undefined;
  readonly actionsLabel?: string | undefined;
  /** How many actions show as buttons before the menu holds the rest. */
  readonly leadActions?: number | undefined;
  /** Where the badges show: beside the moves, or under the copy. */
  readonly badgePlacement?: "trailing" | "copy" | undefined;
  readonly actions?: readonly RuntimeOperatorActionControl[] | undefined;
}

export interface RuntimeStudioOperatorListBlock extends Omit<
  RuntimeOperatorListBlock,
  "items"
> {
  readonly items: readonly RuntimeStudioOperatorListItem[];
}

export interface RuntimeStudioOperatorTableRow extends RuntimeOperatorTableRow {
  readonly compact?: RuntimeOperatorTableCompactRow | undefined;
  readonly actions?: readonly RuntimeOperatorActionControl[] | undefined;
}

export interface RuntimeStudioOperatorTableBlock extends Omit<
  RuntimeOperatorTableBlock,
  "rows"
> {
  readonly query?: RuntimeOperatorQueryDefinition | undefined;
  readonly rows: readonly RuntimeStudioOperatorTableRow[];
}

export interface RuntimeStudioOperatorActionBlock extends RuntimeOperatorActionControl {
  readonly type: "action";
  readonly id?: string | undefined;
}

export interface RuntimeStudioOperatorActionsBlock {
  readonly type: "actions";
  readonly id?: string | undefined;
  readonly items: readonly RuntimeOperatorActionControl[];
}

export type RuntimeStudioOperatorPanelBlock =
  | RuntimeOperatorStatsBlock
  | RuntimeOperatorKeyValuesBlock
  | RuntimeOperatorNoticeBlock
  | RuntimeOperatorWebpageBlock
  | RuntimeOperatorTextBlock
  | RuntimeOperatorGroupBlock
  | RuntimeOperatorFlowBlock
  | RuntimeOperatorMeterBlock
  | RuntimeOperatorProgressBlock
  | RuntimeOperatorSeriesBlock
  | RuntimeOperatorTimelineBlock
  | RuntimeOperatorMonthBlock
  | RuntimeOperatorQueryBlock
  | RuntimeOperatorLinksBlock
  | RuntimeStudioOperatorListBlock
  | RuntimeStudioOperatorTableBlock
  | RuntimeOperatorMatrixBlock<RuntimeStudioOperatorListItem>
  | RuntimeOperatorSpatialBlock
  | RuntimeStudioOperatorActionBlock
  | RuntimeStudioOperatorActionsBlock;

export interface RuntimeStudioOperatorTabsBlock {
  readonly type: "tabs";
  readonly id: string;
  readonly label: string;
  readonly defaultTab: string;
  readonly queryKey?: string | undefined;
  readonly tabs: readonly {
    readonly id: string;
    readonly label: string;
    readonly count?: number | undefined;
    readonly blocks: readonly (
      | RuntimeStudioOperatorPanelBlock
      | RuntimeStudioOperatorCardBlock
      | RuntimeStudioOperatorDetailBlock
      | RuntimeStudioOperatorColumnsBlock
    )[];
  }[];
}

export interface RuntimeStudioOperatorDetailBlock {
  readonly type: "detail";
  readonly id: string;
  readonly queryKey: string;
  readonly empty: string;
  readonly master:
    | RuntimeStudioOperatorListBlock
    | RuntimeStudioOperatorTableBlock
    | RuntimeOperatorMatrixBlock<RuntimeStudioOperatorListItem>
    | RuntimeStudioOperatorColumnsBlock;
  readonly open?:
    | {
        readonly forId: string;
        readonly title: string;
        readonly record?:
          { readonly entityType: string; readonly id: string } | undefined;
        readonly blocks: readonly RuntimeStudioOperatorRegionBlock[];
      }
    | undefined;
}

export interface RuntimeStudioOperatorCardBlock {
  readonly disclosureLabel?: string | undefined;
  readonly type: "card";
  readonly id: string;
  readonly label: string;
  readonly presentation?: "section" | "disclosure" | "feature" | undefined;
  readonly metadata?: readonly string[] | undefined;
  readonly summary?: readonly RuntimeOperatorStatItem[] | undefined;
  readonly tone?: "good" | "warn" | "neutral" | "error" | undefined;
  readonly blocks: readonly RuntimeStudioOperatorPanelBlock[];
}

export type RuntimeStudioOperatorRegionBlock =
  RuntimeStudioOperatorPanelBlock | RuntimeStudioOperatorCardBlock;

export interface RuntimeStudioOperatorColumnsBlock {
  readonly type: "columns";
  readonly id: string;
  readonly primary: readonly RuntimeStudioOperatorRegionBlock[];
  readonly aside: readonly RuntimeStudioOperatorRegionBlock[];
}

export type RuntimeStudioOperatorBlock =
  | RuntimeStudioOperatorPanelBlock
  | RuntimeStudioOperatorTabsBlock
  | RuntimeStudioOperatorDetailBlock
  | RuntimeStudioOperatorColumnsBlock
  | RuntimeStudioOperatorCardBlock;

export interface RuntimeStudioOperatorViewStatus {
  readonly label: string;
  readonly detail?: string | undefined;
  readonly tone?: "good" | "warn" | "neutral" | "error" | undefined;
}

export interface RuntimeStudioOperatorViewFact {
  readonly label: string;
  readonly tone?: "good" | "warn" | "neutral" | "error" | undefined;
}

export interface RuntimeStudioOperatorView {
  readonly kicker?: string | undefined;
  readonly title?: string | undefined;
  readonly description?: string | undefined;
  readonly status?: RuntimeStudioOperatorViewStatus | undefined;
  readonly facts?: readonly RuntimeStudioOperatorViewFact[] | undefined;
  readonly primaryAction?: RuntimeOperatorActionControl | undefined;
  readonly headQuery?: RuntimeOperatorQueryControl | undefined;
  readonly viewQuery?: RuntimeOperatorQueryControl | undefined;
  readonly blocks: readonly RuntimeStudioOperatorBlock[];
}

export interface RuntimeStudioWorkspaceData {
  readonly view: RuntimeStudioOperatorView;
  readonly refreshAfterMs?: number | undefined;
}

export interface RuntimeDashboardDigest {
  readonly items: readonly {
    readonly label: string;
    readonly value: string;
    readonly tone?: "good" | "warn" | undefined;
  }[];
  readonly attention?: number | undefined;
  readonly attentionInInbox?: string | undefined;
}

export interface RuntimeDashboardWidgetData {
  readonly view: RuntimeDashboardOperatorView;
  readonly digest?: RuntimeDashboardDigest | undefined;
}

export interface RuntimeOperatorValidationIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

export type RuntimeOperatorParseResult<T> =
  | {
      readonly success: true;
      readonly data: T;
      /** What was over its limit, and is shown shortened. */
      readonly shortened?: readonly (readonly PropertyKey[])[];
    }
  | {
      readonly success: false;
      readonly issues: readonly RuntimeOperatorValidationIssue[];
    };

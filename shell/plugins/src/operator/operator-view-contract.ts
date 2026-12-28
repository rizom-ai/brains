import type { z } from "@brains/utils/zod";
import type { OperatorSchema } from "./operator-context-contract";
import type {
  OperatorFieldControl,
  OperatorFieldDefinitionBase,
} from "./operator-field-contract";
import type {
  AnyWorkspaceActionDefinition,
  WorkspaceActionInput,
} from "./workspace-action-definition-contract";
import type { OperatorTone, OperatorScalar } from "./operator-view-bounds";
import type {
  OperatorStatItem,
  OperatorStatsBlock,
  OperatorKeyValuesBlock,
  OperatorNoticeBlock,
  OperatorWebpageBlock,
  OperatorTextBlock,
  OperatorGroupBlock,
  OperatorFlowBlock,
  OperatorMeterBlock,
  OperatorProgressBlock,
  OperatorSeriesBlock,
  OperatorTimelineBlock,
} from "./operator-display-blocks";
import type {
  OperatorQuerySelectControl,
  OperatorQueryDefinition,
  OperatorQueryBlock,
  OperatorLinkTarget,
  OperatorLinkItem,
  OperatorLinksBlock,
} from "./operator-link-contract";
import type { OperatorSpatialBlock } from "./operator-spatial-contract";

export interface OperatorCapabilityDefinition {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly confirmation?: "prepared" | undefined;
}

export type WorkspaceActionFormControl = OperatorFieldControl;

export interface WorkspaceActionFormOption {
  readonly value: string;
  readonly label: string;
}

export interface WorkspaceActionFormFieldDefinition extends OperatorFieldDefinitionBase<WorkspaceActionFormControl> {
  /** One line under the field on what it is for. */
  readonly hint?: string | undefined;
  /**
   * Required in the form though the schema leaves it optional, as a lifecycle
   * step's value must be: its action also takes the record alone.
   */
  readonly required?: true | undefined;
  readonly options?: readonly WorkspaceActionFormOption[] | undefined;
  /** Replace this field's label from the selected value of another form field. */
  readonly labelBy?:
    | {
        readonly field: string;
        readonly values: readonly WorkspaceActionFormOption[];
      }
    | undefined;
}

export type WorkspaceActionFormFieldMap<TSchema extends OperatorSchema> =
  TSchema extends z.ZodObject<z.ZodRawShape>
    ? Partial<{
        readonly [
          K in Extract<keyof z.input<TSchema>, string>
        ]: WorkspaceActionFormFieldDefinition;
      }>
    : never;

export interface WorkspaceActionFormDefinition<
  TSchema extends OperatorSchema = OperatorSchema,
> {
  /**
   * Where the form is: on the page, behind its button, or in place of the
   * text it edits, which is read there until someone edits it.
   */
  readonly presentation?: "inline" | "disclosure" | "in-place" | undefined;
  readonly submitLabel?: string | undefined;
  readonly fields: WorkspaceActionFormFieldMap<TSchema>;
}

export interface WorkspaceActionResultFieldDefinition {
  readonly label: string;
  readonly copyable?: boolean | undefined;
  readonly sensitive?: boolean | undefined;
}

export type WorkspaceActionResultFieldMap<TSchema extends OperatorSchema> =
  TSchema extends z.ZodObject<z.ZodRawShape>
    ? {
        readonly [
          K in Extract<keyof z.output<TSchema>, string>
        ]: WorkspaceActionResultFieldDefinition;
      }
    : never;

export interface WorkspaceActionResultDefinition<
  TSchema extends OperatorSchema = OperatorSchema,
> {
  readonly title: string;
  readonly fields: WorkspaceActionResultFieldMap<TSchema>;
}

interface OperatorActionControlBase<
  TDefinition extends AnyWorkspaceActionDefinition,
> {
  readonly action: TDefinition;
  /** Provider-owned display copy; does not alter the action's identity or input. */
  readonly label?: string | undefined;
  readonly capability?: OperatorCapabilityDefinition | undefined;
  readonly disabled?: boolean | undefined;
  /**
   * This control destroys or revokes, where its action may not always do
   * (one action that suspends or reactivates). Overrides the action's flag.
   */
  readonly destructive?: boolean | undefined;
  readonly result?:
    WorkspaceActionResultDefinition<TDefinition["output"]> | undefined;
}

/**
 * Where deriving from the schemas stops, and why.
 *
 * Everything above this point — the bounds and the leaf blocks — is the
 * output of the schema that validates it. Everything below is generic over a
 * plugin's own action definitions and stays hand-written.
 *
 * `OperatorActionControl` is the reason. It is a distributive conditional
 * type that reads `WorkspaceActionInput<TDefinition>`, so an action block's
 * `input` is checked against the schema of the very action it names, and it
 * makes `input` and `form` mutually exclusive in the same step. A Zod schema
 * validates one concrete shape and cannot be generic over types a plugin
 * brings with it, so deriving these would replace that check with an opaque
 * record — strictly worse than what is here.
 *
 * `test/operator-view-action-typing.test.ts` holds that reason to account:
 * its compiler errors stop appearing if this generic is ever flattened.
 *
 * Authors are not left to find bounds by being rejected in production.
 * `safeParseRuntimeStudioOperatorView` and `safeParseRuntimeDashboardWidgetData`
 * are exported for exactly this, and plugins already call them from their own
 * tests.
 */

export type OperatorActionControl<
  TDefinition extends AnyWorkspaceActionDefinition =
    AnyWorkspaceActionDefinition,
> = TDefinition extends AnyWorkspaceActionDefinition
  ? | (OperatorActionControlBase<TDefinition> & {
        readonly input: WorkspaceActionInput<TDefinition>;
        readonly form?: never;
      })
    | (OperatorActionControlBase<TDefinition> & {
        readonly input?: Partial<WorkspaceActionInput<TDefinition>>;
        readonly form: WorkspaceActionFormDefinition<TDefinition["input"]>;
      })
  : never;

export type OperatorActionBlock<TAction extends AnyWorkspaceActionDefinition> =
  OperatorActionControl<TAction> & {
    readonly type: "action";
    readonly id?: string | undefined;
  };

export interface OperatorActionsBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "actions";
  readonly id?: string | undefined;
  readonly items: readonly OperatorActionControl<TAction>[];
}

export interface OperatorBadge {
  readonly label: string;
  readonly tone?: OperatorTone | undefined;
}

export interface OperatorListItem<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly id: string;
  readonly title: string;
  readonly description?: string | undefined;
  readonly metadata?: readonly string[] | undefined;
  /** When the item happened, as an ISO timestamp; a log groups rows by it. */
  readonly at?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly count?: number | undefined;
  readonly badges?: readonly OperatorBadge[] | undefined;
  readonly filterValues?: readonly string[] | undefined;
  readonly links?: readonly OperatorLinkItem[] | undefined;
  readonly tone?: OperatorTone | undefined;
  readonly link?: OperatorLinkTarget | undefined;
  readonly actions?: readonly OperatorActionControl<TAction>[] | undefined;
  /** Trigger copy for a grouped row-action menu. */
  readonly actionsLabel?: string | undefined;
  /**
   * How many of the actions show as buttons before the menu holds the rest,
   * such as a row's one next move beside More.
   */
  readonly leadActions?: number | undefined;
  /**
   * Where the badges show: beside the moves (the default) or under the copy,
   * where a toned date reads as the row’s fact.
   */
  readonly badgePlacement?: "trailing" | "copy" | undefined;
  /** A picture the brain serves, by its path (`/…`), that leads the item. */
  readonly picture?: { readonly src: string; readonly alt: string } | undefined;
}

export interface OperatorListFilterOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number | undefined;
  readonly emphasis?: "gap" | undefined;
}

export interface OperatorListFilter {
  readonly label: string;
  readonly defaultValue: string;
  readonly allValue?: string | undefined;
  readonly options: readonly OperatorListFilterOption[];
}

export interface OperatorListBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "list";
  readonly id: string;
  readonly empty: string;
  /** Reading hierarchy, independent of the workspace or transport rendering it. */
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
  /** What each count counts, written after it, such as "%". */
  readonly unit?: string | undefined;
  readonly filter?: OperatorListFilter | undefined;
  readonly items: readonly OperatorListItem<TAction>[];
}

export interface OperatorTableColumn {
  readonly key: string;
  readonly label: string;
  readonly align?: "start" | "center" | "end" | undefined;
}

export interface OperatorTableFilter {
  readonly key: string;
  readonly label: string;
  readonly values: readonly OperatorScalar[];
}

export interface OperatorTableCompactRow {
  readonly title: string;
  readonly description?: string | undefined;
  readonly metadata?: readonly string[] | undefined;
  readonly badges?: readonly OperatorBadge[] | undefined;
  readonly count?: number | undefined;
  readonly tone?: OperatorTone | undefined;
}

export interface OperatorTableRow<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly id: string;
  readonly cells: Readonly<Record<string, OperatorScalar | readonly string[]>>;
  readonly link?: OperatorLinkTarget | undefined;
  readonly actions?: readonly OperatorActionControl<TAction>[] | undefined;
}

export interface OperatorTableBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "table";
  readonly id: string;
  readonly empty: string;
  readonly filters?: readonly OperatorTableFilter[] | undefined;
  readonly columns: readonly OperatorTableColumn[];
  readonly rows: readonly OperatorTableRow<TAction>[];
}

export interface StudioOperatorTableRow<
  TAction extends AnyWorkspaceActionDefinition,
> extends OperatorTableRow<TAction> {
  /** Source-declared list semantics used when Studio reflows a narrow table. */
  readonly compact?: OperatorTableCompactRow | undefined;
}

export interface StudioOperatorTableBlock<
  TAction extends AnyWorkspaceActionDefinition,
> extends Omit<OperatorTableBlock<TAction>, "rows"> {
  /** Server-backed controls and pagination owned by this collection. */
  readonly query?: OperatorQueryDefinition | undefined;
  readonly rows: readonly StudioOperatorTableRow<TAction>[];
}

/** A card's action that also runs when the card is dropped on another cell. */
export type OperatorMatrixActionControl<
  TAction extends AnyWorkspaceActionDefinition,
> = OperatorActionControl<TAction> & {
  readonly dropTarget?: string | undefined;
};

export interface OperatorMatrixItem<
  TAction extends AnyWorkspaceActionDefinition,
> extends Omit<OperatorListItem<TAction>, "actions"> {
  readonly actions?:
    readonly OperatorMatrixActionControl<TAction>[] | undefined;
}

export interface OperatorMatrixCell<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly id: string;
  readonly label: string;
  readonly tone?: OperatorTone | undefined;
  /** How many it holds, when it shows fewer or to say so beside its name. */
  readonly count?: number | undefined;
  readonly empty: string;
  readonly items: readonly OperatorMatrixItem<TAction>[];
  /** Where the rest are, under the items shown. Studio only. */
  readonly more?:
    { readonly label: string; readonly target: OperatorLinkTarget } | undefined;
}

export interface OperatorMatrixBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "matrix";
  readonly id: string;
  readonly columns?: 1 | 2 | 3 | 4 | undefined;
  readonly cells: readonly OperatorMatrixCell<TAction>[];
}

/** One event on a day of a month. */
export interface OperatorMonthItem {
  readonly id: string;
  /** The day it is on: `2027-03-15`. */
  readonly day: string;
  readonly title: string;
  /** When on that day, as the view words it, such as `09:30`. */
  readonly time?: string | undefined;
  /** What the day is to it, when it is a date and no event: `Due`. */
  readonly label?: string | undefined;
  readonly tone?: OperatorTone | undefined;
  /** What choosing the event opens. */
  readonly link?: OperatorLinkTarget | undefined;
  /** A row elsewhere in the view to mark, for an event with no link. */
  readonly target?: string | undefined;
}

/**
 * A month as a calendar: whole weeks from Monday, each event on its day. The
 * view places events by day, so it decides the time zone.
 */
export interface OperatorMonthBlock {
  readonly type: "month";
  readonly id: string;
  readonly label: string;
  /** The month shown: `2027-03`. */
  readonly month: string;
  /** The day to mark as today, where the view's reader is. */
  readonly today?: string | undefined;
  /** The day a narrow month lists the events of, until its reader picks one. */
  readonly chosen?: string | undefined;
  readonly items: readonly OperatorMonthItem[];
}

export type OperatorPanelBlock<
  TAction extends AnyWorkspaceActionDefinition = never,
> =
  | OperatorStatsBlock
  | OperatorKeyValuesBlock
  | OperatorNoticeBlock
  | OperatorWebpageBlock
  | OperatorTextBlock
  | OperatorGroupBlock
  | OperatorFlowBlock
  | OperatorMeterBlock
  | OperatorProgressBlock
  | OperatorSeriesBlock
  | OperatorTimelineBlock
  | OperatorMonthBlock
  | OperatorQueryBlock
  | OperatorLinksBlock
  | OperatorActionBlock<TAction>
  | OperatorActionsBlock<TAction>
  | OperatorListBlock<TAction>
  | StudioOperatorTableBlock<TAction>
  | OperatorMatrixBlock<TAction>
  | OperatorSpatialBlock;

export interface OperatorTabPanel<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly id: string;
  readonly label: string;
  readonly count?: number | undefined;
  /** Full workspace sections may live in a tab; nested tabs stay disallowed. */
  readonly blocks: readonly (
    | OperatorPanelBlock<TAction>
    | OperatorCardBlock<TAction>
    | OperatorDetailBlock<TAction>
    | OperatorColumnsBlock<TAction>
  )[];
}

export interface OperatorTabsBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "tabs";
  readonly id: string;
  readonly label: string;
  readonly defaultTab: string;
  /** When set, the host reads and writes the selected tab through query state. */
  readonly queryKey?: string | undefined;
  readonly tabs: readonly OperatorTabPanel<TAction>[];
}

/** One stored record, by type and id. */
export interface OperatorRecordRef {
  readonly entityType: string;
  readonly id: string;
}

/**
 * One collection, or a page of them, plus the panels of whichever row is open. The open row is
 * identified by `forId` rather than flagged per item, so the host derives
 * selection from the content it is actually showing.
 */
export interface OperatorDetailBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "detail";
  readonly id: string;
  /** Canonical query field the host writes with the open row's id. */
  readonly queryKey: string;
  /** Rendered in the detail region while nothing is open. */
  readonly empty: string;
  readonly master:
    | OperatorListBlock<TAction>
    | StudioOperatorTableBlock<TAction>
    | OperatorMatrixBlock<TAction>
    /** Sections beside standing facts, which make way for the open row. */
    | OperatorColumnsBlock<TAction>;
  readonly open?:
    | {
        readonly forId: string;
        readonly title: string;
        /** The record this item is, so the host can offer record actions
         * such as Share. A reference only: the host checks its own access. */
        readonly record?: OperatorRecordRef | undefined;
        readonly blocks: readonly OperatorRegionBlock<TAction>[];
      }
    | undefined;
}

export interface OperatorCardBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "card";
  readonly id: string;
  readonly label: string;
  readonly metadata?: readonly string[] | undefined;
  /** Supporting information may start closed without removing its content. */
  readonly presentation?: "section" | "disclosure" | "feature" | undefined;
  /** Separate disclosure trigger; keeps the card heading visible when closed. */
  readonly disclosureLabel?: string | undefined;
  /** Figures a closed disclosure shows beside its label. */
  readonly summary?: readonly OperatorStatItem[] | undefined;
  readonly tone?: OperatorTone | undefined;
  readonly blocks: readonly OperatorPanelBlock<TAction>[];
}

export type OperatorRegionBlock<TAction extends AnyWorkspaceActionDefinition> =
  OperatorPanelBlock<TAction> | OperatorCardBlock<TAction>;

/**
 * A column of work beside a rail of standing facts — the composition every
 * operator surface wants. Regions hold panels and cards, one level deep.
 */
export interface OperatorColumnsBlock<
  TAction extends AnyWorkspaceActionDefinition,
> {
  readonly type: "columns";
  readonly id: string;
  readonly primary: readonly OperatorRegionBlock<TAction>[];
  readonly aside: readonly OperatorRegionBlock<TAction>[];
}

export type OperatorViewBlock<
  TAction extends AnyWorkspaceActionDefinition = never,
> =
  | OperatorPanelBlock<TAction>
  | OperatorTabsBlock<TAction>
  | OperatorDetailBlock<TAction>
  | OperatorColumnsBlock<TAction>
  | OperatorCardBlock<TAction>;

/** Standing state of the surface itself, shown beside its title. */
export interface OperatorViewStatus {
  readonly label: string;
  readonly detail?: string | undefined;
  readonly tone?: OperatorTone | undefined;
}

export interface OperatorView<
  TAction extends AnyWorkspaceActionDefinition = never,
> {
  /** Domain the surface belongs to, above the title. */
  readonly kicker?: string | undefined;
  readonly title?: string | undefined;
  /** What the surface is for, in a sentence. */
  readonly description?: string | undefined;
  readonly status?: OperatorViewStatus | undefined;
  /** The one host-positioned action; in-flow actions remain in blocks. */
  readonly primaryAction?: OperatorActionControl<TAction> | undefined;
  /** One choice shown as a switch in the head, such as a period. */
  readonly headQuery?: OperatorQuerySelectControl | undefined;
  /**
   * How the page shows what it holds, such as Board or List: the first
   * switch in the head.
   */
  readonly viewQuery?: OperatorQuerySelectControl | undefined;
  readonly blocks: readonly OperatorViewBlock<TAction>[];
}

export type StudioWorkspaceView<
  TAction extends AnyWorkspaceActionDefinition = never,
> = OperatorView<TAction>;

export type StudioWorkspaceViewBlock<
  TAction extends AnyWorkspaceActionDefinition = never,
> = OperatorViewBlock<TAction>;

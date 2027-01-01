import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import { assertIdentifier } from "../package-definition";
import { assertText } from "./contract-assertions";

export interface OperatorQueryOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number | undefined;
}

export interface OperatorQuerySelectControl {
  readonly key: string;
  readonly label: string;
  readonly value?: string | undefined;
  readonly allLabel?: string | undefined;
  /** The all choice leads the options instead of closing them. */
  readonly allFirst?: boolean | undefined;
  readonly options: readonly OperatorQueryOption[];
}

/**
 * Free text in the query: one field, written to the URL when the person
 * submits it, beside the choices. An emptied field leaves the query.
 */
export interface OperatorQuerySearchControl {
  readonly key: string;
  readonly label: string;
  readonly value?: string | undefined;
  readonly placeholder?: string | undefined;
}

export interface OperatorQueryDefinition {
  readonly search?: OperatorQuerySearchControl | undefined;
  readonly controls: readonly OperatorQuerySelectControl[];
  readonly pagination?:
    | {
        readonly offset: number;
        readonly limit: number;
        readonly total: number;
        readonly label?: string | undefined;
      }
    | undefined;
}

export interface OperatorQueryBlock extends OperatorQueryDefinition {
  readonly type: "query";
  readonly id: string;
}

export interface OperatorEntityCatalogDefinition {
  readonly kind: "rizom-entity-catalog";
  readonly id: string;
  readonly label: string;
}

export function defineEntityCatalog(definition: {
  readonly id: string;
  readonly label: string;
}): OperatorEntityCatalogDefinition {
  assertIdentifier(definition.id, "Entity catalog id");
  assertText(definition.label, `Entity catalog "${definition.id}" label`);
  return Object.freeze({ kind: "rizom-entity-catalog", ...definition });
}

export interface OperatorExternalLinkTarget {
  readonly external: string;
}

export interface OperatorEntityLinkTarget {
  readonly entity: AnyEntityDefinition;
  readonly id: string;
}

export type OperatorLaunchIntent =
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
  /** Open Studio's new-entry editor without saving anything. */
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

export interface OperatorCatalogEntityLinkTarget {
  readonly catalog: OperatorEntityCatalogDefinition;
  readonly entityType: string;
  readonly id: string;
}

export interface OperatorLaunchLinkTarget {
  readonly launch: OperatorLaunchIntent;
}

/**
 * Opens a row of the enclosing detail block's master. Legal only on rows of
 * that master, so it names no block and cannot dangle across the view.
 */
export interface OperatorDetailLinkTarget {
  readonly detail: { readonly itemId: string };
}

/**
 * Changes the workspace's own query: each key set to its value, or taken out
 * when null, such as "Show all" or the next record of a walk. Studio only: a
 * Dashboard widget has no query of its own.
 */
export interface OperatorQueryLinkTarget {
  readonly query: Readonly<Record<string, string | null>>;
}

export type OperatorLinkTarget =
  | OperatorExternalLinkTarget
  | OperatorEntityLinkTarget
  | OperatorCatalogEntityLinkTarget
  | OperatorLaunchLinkTarget
  | OperatorDetailLinkTarget
  | OperatorQueryLinkTarget;

export interface OperatorLinkItem {
  readonly label: string;
  readonly target: OperatorLinkTarget;
}

export interface OperatorLinksBlock {
  readonly type: "links";
  readonly id?: string | undefined;
  readonly items: readonly OperatorLinkItem[];
}

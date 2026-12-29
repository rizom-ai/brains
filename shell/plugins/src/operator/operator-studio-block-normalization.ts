import type { UserPermissionLevel } from "@brains/templates";
import type { AnyWorkspaceActionDefinition } from "./workspace-action-definition-contract";
import type {
  StudioBlockSource,
  StudioRegionSource,
  StudioListItemSource,
} from "./operator-studio-source-types";
import { normalizeActionControls } from "./operator-action-normalization";
import { definedFields } from "@brains/utils/strip-undefined";
import type {
  RuntimeOperatorActionControl,
  RuntimeStudioOperatorActionBlock,
  RuntimeStudioOperatorListItem,
  RuntimeStudioOperatorPanelBlock,
  RuntimeStudioOperatorDetailBlock,
  RuntimeStudioOperatorCardBlock,
  RuntimeStudioOperatorRegionBlock,
  RuntimeStudioOperatorColumnsBlock,
  RuntimeStudioOperatorBlock,
  RuntimeOperatorValidationIssue,
} from "./operator-view-runtime-types";

/** Panels may nest in containers; containers may not nest in each other. */
function isPanelBlock(
  block: RuntimeStudioOperatorBlock,
): block is RuntimeStudioOperatorPanelBlock {
  return (
    block.type !== "tabs" &&
    block.type !== "detail" &&
    block.type !== "columns" &&
    block.type !== "card"
  );
}

function actionBlock(
  action: RuntimeOperatorActionControl,
  id: string | undefined,
): RuntimeStudioOperatorActionBlock {
  return {
    type: "action",
    ...(id ? { id } : {}),
    ...action,
  };
}

/**
 * Normalizes one item of a Studio list or matrix cell: copies the fields it
 * declares and resolves its actions, reporting their issues under `itemPath`.
 * The actions label travels only with actions that survive normalization.
 */
export function normalizeStudioListItem(
  item: StudioListItemSource,
  itemPath: readonly PropertyKey[],
  declared: readonly AnyWorkspaceActionDefinition[],
  permission: UserPermissionLevel,
): {
  readonly item: RuntimeStudioOperatorListItem;
  readonly issues: readonly RuntimeOperatorValidationIssue[];
} {
  const actions = normalizeActionControls(
    item.actions ?? [],
    declared,
    permission,
    [...itemPath, "actions"],
  );
  return {
    item: {
      id: item.id,
      title: item.title,
      ...(item.description ? { description: item.description } : {}),
      ...(item.metadata ? { metadata: item.metadata } : {}),
      ...(item.at ? { at: item.at } : {}),
      ...(item.tags ? { tags: item.tags } : {}),
      ...definedFields({ count: item.count }),
      ...(item.badges ? { badges: item.badges } : {}),
      ...definedFields({ badgePlacement: item.badgePlacement }),
      ...(item.filterValues ? { filterValues: item.filterValues } : {}),
      ...(item.links ? { links: item.links } : {}),
      ...(item.tone ? { tone: item.tone } : {}),
      ...(item.link ? { link: item.link } : {}),
      ...(item.picture ? { picture: item.picture } : {}),
      ...(actions.controls.length > 0
        ? {
            actions: actions.controls,
            ...definedFields({
              actionsLabel: item.actionsLabel,
              leadActions: item.leadActions,
            }),
          }
        : {}),
    },
    issues: actions.issues,
  };
}

export function normalizeStudioBlock(
  block: StudioBlockSource | StudioRegionSource,
  blockIndex: number,
  declared: readonly AnyWorkspaceActionDefinition[],
  permission: UserPermissionLevel,
): {
  readonly block?: RuntimeStudioOperatorBlock | undefined;
  readonly issues: readonly RuntimeOperatorValidationIssue[];
} {
  switch (block.type) {
    case "list": {
      const issues: RuntimeOperatorValidationIssue[] = [];
      const items = block.items.map((item, itemIndex) => {
        const normalized = normalizeStudioListItem(
          item,
          ["blocks", blockIndex, "items", itemIndex],
          declared,
          permission,
        );
        issues.push(...normalized.issues);
        return normalized.item;
      });
      return {
        block: {
          type: "list",
          id: block.id,
          empty: block.empty,
          ...(block.presentation ? { presentation: block.presentation } : {}),
          ...(block.unit ? { unit: block.unit } : {}),
          ...(block.filter ? { filter: block.filter } : {}),
          items,
        },
        issues,
      };
    }
    case "table": {
      const issues: RuntimeOperatorValidationIssue[] = [];
      const rows = block.rows.map((row, rowIndex) => {
        const actions = normalizeActionControls(
          row.actions ?? [],
          declared,
          permission,
          ["blocks", blockIndex, "rows", rowIndex, "actions"],
        );
        issues.push(...actions.issues);
        return {
          id: row.id,
          cells: row.cells,
          ...(row.compact ? { compact: row.compact } : {}),
          ...(row.link ? { link: row.link } : {}),
          ...(actions.controls.length > 0 ? { actions: actions.controls } : {}),
        };
      });
      return {
        block: {
          type: "table",
          id: block.id,
          empty: block.empty,
          ...(block.filters ? { filters: block.filters } : {}),
          ...(block.query ? { query: block.query } : {}),
          columns: block.columns,
          rows,
        },
        issues,
      };
    }
    case "matrix": {
      const issues: RuntimeOperatorValidationIssue[] = [];
      const cells = block.cells.map((cell, cellIndex) => ({
        id: cell.id,
        label: cell.label,
        ...(cell.tone ? { tone: cell.tone } : {}),
        ...definedFields({ count: cell.count, more: cell.more }),
        empty: cell.empty,
        items: cell.items.map((item, itemIndex) => {
          const normalized = normalizeStudioListItem(
            item,
            ["blocks", blockIndex, "cells", cellIndex, "items", itemIndex],
            declared,
            permission,
          );
          issues.push(...normalized.issues);
          return normalized.item;
        }),
      }));
      return {
        block: {
          type: "matrix",
          id: block.id,
          ...(block.columns ? { columns: block.columns } : {}),
          cells,
        },
        issues,
      };
    }
    case "tabs": {
      const issues: RuntimeOperatorValidationIssue[] = [];
      const tabs = block.tabs.map((tab) => {
        const blocks: (
          | RuntimeStudioOperatorPanelBlock
          | RuntimeStudioOperatorCardBlock
          | RuntimeStudioOperatorDetailBlock
          | RuntimeStudioOperatorColumnsBlock
        )[] = [];
        for (const [panelIndex, panelBlock] of tab.blocks.entries()) {
          const normalized = normalizeStudioBlock(
            panelBlock,
            panelIndex,
            declared,
            permission,
          );
          issues.push(...normalized.issues);
          if (normalized.block && normalized.block.type !== "tabs") {
            blocks.push(normalized.block);
          }
        }
        return {
          id: tab.id,
          label: tab.label,
          ...definedFields({ count: tab.count }),
          blocks,
        };
      });
      return {
        block: {
          type: "tabs",
          id: block.id,
          label: block.label,
          defaultTab: block.defaultTab,
          ...(block.queryKey ? { queryKey: block.queryKey } : {}),
          tabs,
        },
        issues,
      };
    }
    case "card": {
      const issues: RuntimeOperatorValidationIssue[] = [];
      const panels: RuntimeStudioOperatorPanelBlock[] = [];
      for (const [panelIndex, panel] of block.blocks.entries()) {
        const normalized = normalizeStudioBlock(
          panel,
          panelIndex,
          declared,
          permission,
        );
        issues.push(...normalized.issues);
        if (normalized.block && isPanelBlock(normalized.block)) {
          panels.push(normalized.block);
        }
      }
      return {
        block: {
          type: "card",
          id: block.id,
          label: block.label,
          ...(block.presentation ? { presentation: block.presentation } : {}),
          ...definedFields({ disclosureLabel: block.disclosureLabel }),
          ...(block.metadata ? { metadata: block.metadata } : {}),
          ...(block.summary ? { summary: block.summary } : {}),
          ...(block.tone ? { tone: block.tone } : {}),
          blocks: panels,
        },
        issues,
      };
    }
    case "columns": {
      const issues: RuntimeOperatorValidationIssue[] = [];
      const region = (
        entries: readonly StudioRegionSource[],
      ): RuntimeStudioOperatorRegionBlock[] => {
        const out: RuntimeStudioOperatorRegionBlock[] = [];
        for (const [index, entry] of entries.entries()) {
          const normalized = normalizeStudioBlock(
            entry,
            index,
            declared,
            permission,
          );
          issues.push(...normalized.issues);
          const candidate = normalized.block;
          if (
            candidate &&
            (isPanelBlock(candidate) || candidate.type === "card")
          ) {
            out.push(candidate);
          }
        }
        return out;
      };
      return {
        block: {
          type: "columns",
          id: block.id,
          primary: region(block.primary),
          aside: region(block.aside),
        },
        issues,
      };
    }
    case "detail": {
      const issues: RuntimeOperatorValidationIssue[] = [];
      const master = normalizeStudioBlock(
        block.master,
        blockIndex,
        declared,
        permission,
      );
      issues.push(...master.issues);
      const masterBlock = master.block;
      if (
        !masterBlock ||
        (masterBlock.type !== "list" &&
          masterBlock.type !== "table" &&
          masterBlock.type !== "matrix" &&
          masterBlock.type !== "columns")
      ) {
        return { issues };
      }
      const openBlocks: RuntimeStudioOperatorRegionBlock[] = [];
      for (const [panelIndex, panelBlock] of (
        block.open?.blocks ?? []
      ).entries()) {
        const normalized = normalizeStudioBlock(
          panelBlock,
          panelIndex,
          declared,
          permission,
        );
        issues.push(...normalized.issues);
        const candidate = normalized.block;
        if (
          candidate &&
          (isPanelBlock(candidate) || candidate.type === "card")
        ) {
          openBlocks.push(candidate);
        }
      }
      return {
        block: {
          type: "detail",
          id: block.id,
          queryKey: block.queryKey,
          empty: block.empty,
          master: masterBlock,
          ...(block.open
            ? {
                open: {
                  forId: block.open.forId,
                  title: block.open.title,
                  ...(block.open.record && {
                    record: {
                      entityType: block.open.record.entityType,
                      id: block.open.record.id,
                    },
                  }),
                  blocks: openBlocks,
                },
              }
            : {}),
        },
        issues,
      };
    }
    case "action": {
      const result = normalizeActionControls(
        [block],
        declared,
        permission,
        ["blocks"],
        [blockIndex],
      );
      const action = result.controls[0];
      return {
        ...(action
          ? {
              block: actionBlock(action, block.id),
            }
          : {}),
        issues: result.issues,
      };
    }
    case "actions": {
      const result = normalizeActionControls(
        block.items,
        declared,
        permission,
        ["blocks", blockIndex, "items"],
      );
      return {
        block: {
          type: "actions",
          ...(block.id ? { id: block.id } : {}),
          items: result.controls,
        },
        issues: result.issues,
      };
    }
    default:
      return { block, issues: [] };
  }
}

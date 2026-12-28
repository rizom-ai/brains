import { agendaEntries, type Link, type ListItem } from "./agenda-actions";
import {
  LINKABLE_ID_LENGTH,
  OPPORTUNITY,
  type AgendaRow,
  type EntryLink,
  type Focus,
} from "./agenda-schemas";
import { LABEL_LENGTH, short } from "./agenda-wording";

export interface CatalogLink {
  label: string;
  target: { catalog: typeof agendaEntries; entityType: string; id: string };
}

export function catalogLink(link: EntryLink): CatalogLink[] {
  return link.id.length <= LINKABLE_ID_LENGTH
    ? [
        {
          label: short(link.label, LABEL_LENGTH),
          target: {
            catalog: agendaEntries,
            entityType: link.entityType,
            id: link.id,
          },
        },
      ]
    : [];
}

export function editorLink(id: string): CatalogLink[] {
  return catalogLink({
    label: "Open in editor",
    entityType: OPPORTUNITY,
    id,
  });
}

export function queryLink(
  label: string,
  query: Readonly<Record<string, string | null>>,
): Link {
  return { label, target: { query } };
}

/** A row opens its record beside the list; one opened so leaves the walk. */
export function openLink(id: string): Pick<ListItem, "link"> {
  return { link: { query: { opportunity: id, triage: null } } };
}

/** The projects a record is in, and the way into one while it has none. */
export function projectLinks(
  record: Pick<AgendaRow | Focus, "id" | "projects" | "canStart">,
): Link[] {
  return [
    ...(record.projects ?? []).map(({ title, value, count }) => ({
      label: `${title.slice(0, 120)}${count === undefined ? "" : ` · ${count} to take`}`,
      target: { launch: { target: "project" as const, value } },
    })),
    ...(record.canStart && record.id.length <= LINKABLE_ID_LENGTH
      ? [
          {
            label: "Go for it with a project…",
            target: {
              launch: { target: "opportunity-project" as const, id: record.id },
            },
          },
        ]
      : []),
  ];
}

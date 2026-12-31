import {
  defineStudioWorkspace,
  workspaceAskOf,
  type StudioWorkspaceDefinition,
} from "@brains/sdk/services";
import {
  PLAIN_ACTIONS,
  agendaEntries,
  agendaRead,
  decideByAction,
  doneAction,
  passAction,
  rewordAction,
  submitAction,
} from "./agenda-actions";
import { boardBlock, listBlock, listFilters } from "./agenda-board-and-list";
import { addBlock, overviewBlocks } from "./agenda-overview";
import { openedPane } from "./agenda-record-pane";
import {
  LENSES,
  OPPORTUNITY,
  OPPORTUNITY_LIFECYCLE_INPUT,
  PAGE_LIMIT,
  agendaQuerySchema,
  dataSchema,
  listAsked,
  readInput,
} from "./agenda-schemas";
import { headFacts, sections } from "./agenda-sections";
import { proposeProject } from "./project-proposal";

export const opportunityAgenda: StudioWorkspaceDefinition<
  "opportunities",
  typeof dataSchema,
  readonly [
    typeof proposeProject,
    ...typeof PLAIN_ACTIONS,
    typeof submitAction,
    typeof passAction,
    typeof doneAction,
    typeof decideByAction,
    typeof rewordAction,
  ],
  typeof agendaQuerySchema
> = defineStudioWorkspace({
  id: "opportunities",
  label: "Opportunities",
  description:
    "What to act on now, next steps, what to decide and what waits on others.",
  // Beside the action board, which shares the priority and sorts first by id.
  priority: 17,
  permission: "admin",
  section: "work",
  keywords: ["Opportunity agenda", "Agenda"],
  entityCatalog: agendaEntries,
  query: agendaQuerySchema,
  data: dataSchema,
  actions: [
    proposeProject,
    ...PLAIN_ACTIONS,
    submitAction,
    passAction,
    doneAction,
    decideByAction,
    rewordAction,
  ],
  lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
  opens: {
    entityType: OPPORTUNITY,
    queryKey: "opportunity",
    // Every record is in the page's own list, so the Library keeps none.
    list: { view: "list" },
  },
  ask: workspaceAskOf(
    agendaRead,
    (query) => {
      const asked = query.get(agendaQuerySchema);
      const { q, status, sort } = listAsked(asked) ?? {};
      return {
        q,
        status,
        sort,
        project: asked.project,
        ...(asked.view === "board" || asked.view === "list"
          ? { view: asked.view }
          : {}),
        lens: readInput.shape.lens.catch(undefined).parse(asked.lens),
        show: readInput.shape.show.catch(undefined).parse(asked.show),
      };
    },
    { presents: true },
  ),
  // The agent reads and moves records through opportunity-agenda_list and _act.
  agent: false,
  view: ({ data }) => {
    const facts = headFacts(data);
    const open = openedPane(data);
    const { shown } = data;
    const list = shown?.list;
    return {
      title: "Opportunities",
      ...(facts.length > 0 ? { facts } : {}),
      viewQuery: {
        key: "view",
        label: "View",
        allLabel: "Agenda",
        allFirst: true,
        ...(shown ? { value: list ? "list" : "board" } : {}),
        options: [
          { value: "board", label: "Board" },
          { value: "list", label: "List" },
        ],
      },
      // The lens as a switch in the head, beside the title.
      headQuery: {
        key: "lens",
        label: "Lens",
        allLabel: "All",
        allFirst: true,
        ...(data.lens ? { value: data.lens } : {}),
        options: LENSES.map(({ value, label }) => ({
          value,
          label,
          count:
            data.lensCounts.find((candidate) => candidate.value === value)
              ?.count ?? 0,
        })),
      },
      blocks: [
        ...(data.projectChoices?.length
          ? [
              {
                type: "query" as const,
                id: "opportunity-project-filter",
                controls: [
                  {
                    key: "project",
                    label: "Project",
                    allLabel: "All projects",
                    ...(data.project && { value: data.project }),
                    options: data.projectChoices,
                  },
                ],
              },
            ]
          : []),
        ...(list ? [listFilters(list)] : []),
        ...(shown ? [addBlock] : []),
        {
          type: "detail" as const,
          id: "agenda-detail",
          // Closing what is open leaves the walk, or the record.
          queryKey: data.triage ? "triage" : "opportunity",
          empty: "Select an opportunity to read it.",
          master: shown
            ? list
              ? listBlock(shown, data)
              : boardBlock(shown, data)
            : {
                type: "columns" as const,
                id: "agenda",
                primary: sections(data),
                aside: overviewBlocks(data),
              },
          ...(open ? { open } : {}),
        },
        ...(list && list.total > PAGE_LIMIT
          ? [
              {
                type: "query" as const,
                id: "opportunity-pages",
                controls: [],
                pagination: {
                  offset: list.offset,
                  limit: PAGE_LIMIT,
                  total: list.total,
                },
              },
            ]
          : []),
      ],
    };
  },
});

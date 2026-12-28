import type { AgendaBlock } from "./agenda-actions";
import { queryLink } from "./agenda-links";
import { statusLabel, type AgendaData } from "./agenda-schemas";
import { LINE_LENGTH, count, short } from "./agenda-wording";

/** How far records get, what is in play, and why records were passed. */
export function overviewBlocks(data: AgendaData): AgendaBlock[] {
  const { overview } = data;
  const max = Math.max(1, ...overview.counts.map(({ count: n }) => n));
  return [
    {
      type: "card",
      id: "reach",
      label: "How far records get",
      metadata: [`${overview.lost} lost · ${overview.passed} passed`],
      blocks: [
        {
          type: "meters",
          id: "reach-counts",
          items: overview.counts.map(({ status, count: n }) => ({
            id: status,
            label: statusLabel(status),
            value: n,
            max,
          })),
        },
      ],
    },
    {
      type: "card",
      id: "in-play",
      label: "In play",
      blocks: [
        {
          type: "key-values",
          id: "in-play-sums",
          items: [
            { label: "Pursuing (in)", value: overview.pursuing },
            { label: "Out for decision", value: overview.out },
            { label: "Without an amount", value: overview.missing },
            { label: "Without a clear amount", value: overview.unclear },
            {
              label: "Without a deadline",
              value: `${overview.undatedPursued} of ${overview.pursued}`,
              ...(overview.undatedPursued > 0 ? { tone: "warn" as const } : {}),
            },
          ],
        },
      ],
    },
    {
      type: "card",
      id: "pass-reasons",
      label: "Why we passed",
      blocks: [
        {
          type: "list",
          id: "pass-reasons-rows",
          presentation: "ranked",
          empty: "Nothing passed yet.",
          items: [
            ...overview.themes.map(({ theme, count: n }, index) => ({
              id: `theme-${index + 1}`,
              title: short(theme, LINE_LENGTH),
              count: n,
            })),
            ...(overview.ungrouped > 0
              ? [
                  {
                    id: "not-grouped",
                    title: "Not grouped yet",
                    count: overview.ungrouped,
                  },
                ]
              : []),
          ],
        },
        ...(overview.passed > 0
          ? [
              {
                type: "links" as const,
                id: "pass-reasons-more",
                items: [
                  queryLink(
                    `Show the ${count(overview.passed, "passed record", "passed records")}`,
                    { view: "list", status: "passed", show: null },
                  ),
                ],
              },
            ]
          : []),
      ],
    },
    addBlock,
  ];
}

export const addBlock: AgendaBlock = {
  type: "links",
  id: "add",
  items: [
    {
      label: "Add an opportunity in chat",
      target: {
        launch: {
          target: "ask-in-chat",
          question: "Add an opportunity: ",
        },
      },
    },
  ],
};

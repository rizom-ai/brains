import type { StudioArea } from "./studio-areas";

/** One page a section holds, as the phone lists it. */
export interface PhoneTabOption {
  value: string;
  href: string;
  label: string;
  accessibleLabel?: string | undefined;
  /** A heading within the section's destination picker. */
  group?: string | undefined;
  tally?: number | undefined;
  attention?: number | undefined;
}

export interface PhoneTabGroup {
  area: StudioArea;
  label: string;
  options: readonly PhoneTabOption[];
}

/** A section's tab: what it holds, where a lone destination goes, and its attention. */
export interface PhoneTab {
  area: StudioArea;
  label: string;
  /** The direct destination when this is a single-page section. */
  main: PhoneTabOption;
  options: readonly PhoneTabOption[];
  /** The page open now is in this section. */
  active: boolean;
  /** What in the section asks for attention, summed. */
  attention: number;
}

/**
 * One tab per section that holds anything. Multi-page sections open a picker;
 * single-page sections open directly. The current section stays marked while
 * browsing, and attention is kept separate from entry tallies.
 */
export function phoneTabs(
  groups: readonly PhoneTabGroup[],
  activeValue: string,
): PhoneTab[] {
  return groups.flatMap((group) => {
    const [main] = group.options;
    if (!main) return [];
    return [
      {
        area: group.area,
        label: group.label,
        main,
        options: group.options,
        active: group.options.some((option) => option.value === activeValue),
        attention: group.options.reduce(
          (sum, option) => sum + (option.attention ?? 0),
          0,
        ),
      },
    ];
  });
}

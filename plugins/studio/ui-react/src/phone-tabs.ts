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
  /** A roll-up already includes the attention of its destinations. */
  attention?: number | undefined;
  area: StudioArea;
  label: string;
  options: readonly PhoneTabOption[];
}

/** A section's tab: where it opens, what it holds, and whether it needs you. */
export interface PhoneTab {
  area: StudioArea;
  label: string;
  /** Direct destination when the tab doesn't open a list. */
  main: PhoneTabOption;
  opensSheet: boolean;
  options: readonly PhoneTabOption[];
  /** The page open now is in this section. */
  active: boolean;
  /** What in the section asks for attention. */
  attention: number;
}

/**
 * The chevron always means a choice, regardless of the current section.
 * A section with just one destination opens that page directly.
 */
export function phoneTabs(
  groups: readonly PhoneTabGroup[],
  activeValue: string,
): PhoneTab[] {
  return groups.flatMap((group) => {
    const [main] = group.options;
    if (!main) return [];
    const active = group.options.some((option) => option.value === activeValue);
    return [
      {
        area: group.area,
        label: group.label,
        main,
        options: group.options,
        active,
        opensSheet: group.options.length > 1,
        attention:
          group.attention ??
          group.options.reduce(
            (sum, option) => sum + (option.attention ?? 0),
            0,
          ),
      },
    ];
  });
}

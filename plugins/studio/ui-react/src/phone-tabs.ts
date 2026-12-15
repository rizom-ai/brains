import type { StudioArea } from "./studio-areas";
import { LEAF_AREAS } from "./studio-navigation-model";

/** One page a section holds, as the phone lists it. */
export interface PhoneTabOption {
  value: string;
  href: string;
  label: string;
  accessibleLabel?: string | undefined;
  tally?: number | undefined;
  attention?: number | undefined;
}

export interface PhoneTabGroup {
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
  /** What in the section asks for attention, summed. */
  attention: number;
}

/**
 * Browse Library, Publish and Brain in place, like the sidebar. Home and
 * Chat have their own landing pages; tap again for their other destinations.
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
        opensSheet:
          group.options.length > 1 &&
          (active || LEAF_AREAS.includes(group.area)),
        attention: group.options.reduce(
          (sum, option) => sum + (option.attention ?? 0),
          0,
        ),
      },
    ];
  });
}

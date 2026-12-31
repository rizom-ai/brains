import { useState } from "react";
import type { StudioArea } from "../../src/navigation-tree";

export interface NavigationTree {
  /** The section whose pages are listed: where you are, or one you opened. */
  openArea: StudioArea | null;
  /** Whether a section was opened to look at, rather than for where you are. */
  browsing: boolean;
  /** List a section's pages, or fold them, without leaving the open page. */
  toggleArea: (area: StudioArea) => void;
  /** List a section's pages. */
  showArea: (area: StudioArea) => void;
  /** Show the section you are in again. */
  endBrowsing: () => void;
}

/**
 * Which section the menu has open. A section's name opens its page; the arrow
 * beside it only lists its pages, so a look around never leaves a draft.
 */
export function useNavigationTree(input: {
  /** The section the open page is in. */
  currentArea: StudioArea | null;
  /** The open page; a change of it ends the look around. */
  current: string | null;
}): NavigationTree {
  const { currentArea, current } = input;
  // Undefined follows the open page; null has every section folded.
  const [browsed, setBrowsed] = useState<StudioArea | null | undefined>(
    undefined,
  );
  const [lastPage, setLastPage] = useState(current);
  // Set during render on purpose: Back and Forward, which no click here can
  // observe, must show the page's own section on the same paint.
  if (current !== lastPage) {
    setLastPage(current);
    setBrowsed(undefined);
  }
  const openArea = browsed === undefined ? currentArea : browsed;
  return {
    openArea,
    browsing: browsed != null,
    toggleArea: (area) => setBrowsed(openArea === area ? null : area),
    showArea: setBrowsed,
    endBrowsing: () => setBrowsed(undefined),
  };
}

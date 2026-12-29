import { useEffect, type RefObject } from "react";

/**
 * A docked panel opened from one of `openers` takes focus to its `initial`
 * control, as soon as that control is enabled; mounted any other way (moving
 * to another entry) it leaves focus alone. When it closes with focus inside
 * it, focus goes back to its opener.
 */
export function usePanelFocus(
  panel: RefObject<HTMLElement | null> | null,
  initial: string,
  openers: string,
): void {
  useEffect(() => {
    if (!panel) return;
    const node = panel.current;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    // Taking focus waits for the control; anyone moving focus meanwhile wins.
    const take = (): boolean => {
      const active = document.activeElement;
      if (active !== opener && active !== document.body && active !== null)
        return true;
      const target = node?.querySelector<HTMLElement>(initial);
      if (!target || target.matches(":disabled")) return false;
      target.focus();
      return true;
    };
    const waiting =
      node !== null && opener?.matches(openers) === true && !take()
        ? new MutationObserver(() => {
            if (take()) waiting?.disconnect();
          })
        : null;
    if (node)
      waiting?.observe(node, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["disabled"],
      });
    return (): void => {
      waiting?.disconnect();
      const active = document.activeElement;
      const inside =
        node !== null &&
        (active === null || active === document.body || node.contains(active));
      if (inside && opener?.isConnected) opener.focus();
    };
  }, [panel, initial, openers]);
}

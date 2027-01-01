import { createContext, useContext, type Context } from "react";

/**
 * How a Studio link opens in place where the page provides it, as Chat does;
 * without it a link is an ordinary link.
 */
const StudioLinkNavigation: Context<((href: string) => void) | null> =
  createContext<((href: string) => void) | null>(null);

export const StudioLinkNavigationProvider: typeof StudioLinkNavigation.Provider =
  StudioLinkNavigation.Provider;

export function useStudioLinkNavigation(): ((href: string) => void) | null {
  return useContext(StudioLinkNavigation);
}

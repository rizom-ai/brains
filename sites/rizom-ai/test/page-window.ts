import { Window } from "happy-dom";

/**
 * A browser window at an address of the site, for the page's own markup.
 * Its stylesheet links are not fetched: `rizom.test` has no server, and a
 * test that waits for the page would wait for the network to say so.
 */
export const pageWindow = (path: string): Window =>
  new Window({
    url: `https://rizom.test${path}`,
    settings: {
      disableCSSFileLoading: true,
      handleDisabledFileLoadingAsSuccess: true,
    },
  });

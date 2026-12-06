import script from "./storyfold.boot.js" with { type: "text" };

/** Served as a real file (template staticAssets), since a script-src CSP blocks data: URIs. */
export const STORYFOLD_SCRIPT_SRC = "/scripts/storyfold.js";

export const storyfoldScript: string = script;

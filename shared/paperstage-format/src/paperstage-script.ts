import { paperstageScript as script } from "paperstage";

/** Served as a real file (template staticAssets), since a script-src CSP blocks data: URIs. */
export const PAPERSTAGE_SCRIPT_SRC = "/scripts/paperstage.js";

export const paperstageScript: string = script;

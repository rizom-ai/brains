import { capitalize } from "@brains/utils/string-utils";
import type { AuthAccountSessionSummary } from "@brains/contracts";

export function initials(displayName: string): string {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 1).toUpperCase())
    .join("");
}

export function studioEntityHref(
  studioPath: string,
  entityReference: string,
): string | undefined {
  const separator = entityReference.indexOf("/");
  if (separator <= 0 || separator === entityReference.length - 1) {
    return undefined;
  }
  const entityType = entityReference.slice(0, separator);
  const entityId = entityReference.slice(separator + 1);
  const base = studioPath === "/" ? "" : studioPath.replace(/\/+$/, "");
  return `${base}/entities/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * An account date as a person reads it, "1 Jan 2025", on the reader's own
 * calendar; session and app password times arrive in seconds.
 */
export function accountDate(value: number, milliseconds = false): string {
  const date = new Date(milliseconds ? value : value * 1000);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

const CHANNEL_NAMES: Readonly<Record<string, string>> = {
  email: "Email",
  discord: "Discord",
  slack: "Slack",
  matrix: "Matrix",
  mcp: "MCP",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  signal: "Signal",
  github: "GitHub",
  linkedin: "LinkedIn",
};

/** A linked channel's type as a name: "email" reads "Email". */
export function channelName(type: string): string {
  return CHANNEL_NAMES[type] ?? capitalize(type);
}

/**
 * A session row's name, and the device to show in its detail line. A session
 * with a device is named by it ("Firefox on macOS"); the current session keeps
 * its own name and carries the device in its detail instead.
 */
export function accountSessionRow(
  session: AuthAccountSessionSummary,
  names: { current: string; unlabeled: string },
): { name: string; device?: string } {
  if (session.current) {
    return {
      name: names.current,
      ...(session.device ? { device: session.device } : {}),
    };
  }
  return { name: session.device ?? names.unlabeled };
}

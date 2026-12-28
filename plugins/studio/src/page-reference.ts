import { sha256Hex } from "@brains/utils/hash";
import type { StudioPageRow } from "@brains/contracts/studio-page-context";
import { isRecord } from "@brains/utils/is-record";

/** A comparison, not authority. Re-read through the provider for each turn. */
export function pageVersion(
  user: string,
  page: string,
  query: Readonly<Record<string, string>>,
  data: unknown,
): string {
  return sha256Hex(
    JSON.stringify([
      user,
      page,
      Object.entries(query).sort(([a], [b]) => a.localeCompare(b)),
      isRecord(data) ? data["view"] : null,
    ]),
  );
}

/**
 * The order of the rows as each page was last shown, by its version, so that
 * "the first one" is the row someone saw and not what moved there since. Only
 * for the latest pages, and gone after a restart: then the brain asks.
 */
export class PageOrders {
  private readonly orders = new Map<string, StudioPageRow[][]>();
  private readonly limit: number;

  constructor(limit = 500) {
    this.limit = limit;
  }

  keep(version: string, data: unknown): void {
    this.orders.delete(version);
    this.orders.set(version, pageOrder(data));
    const [oldest] = this.orders.keys();
    if (this.orders.size > this.limit && oldest) this.orders.delete(oldest);
  }

  /** A version is of one user's page and query, so it finds nobody else's. */
  seen(version: string | undefined): StudioPageRow[][] | undefined {
    return version ? this.orders.get(version) : undefined;
  }
}

/** Whether the rows stand elsewhere now than in the order someone saw. */
export function movedSince(seen: StudioPageRow[][], data: unknown): boolean {
  const ids = (order: StudioPageRow[][]): string =>
    JSON.stringify(order.map((rows) => rows.map(({ id }) => id)));
  return ids(seen) !== ids(pageOrder(data));
}

/** Preserve separate lists/columns. Never inspect action inputs, detail text or links as records. */
export function pageOrder(data: unknown): StudioPageRow[][] {
  const groups: StudioPageRow[][] = [];
  let remaining = 40;
  function items(rows: unknown): void {
    if (!Array.isArray(rows) || !rows.length) return;
    const shown: StudioPageRow[] = [];
    for (const row of rows) {
      if (!remaining) break;
      if (
        !isRecord(row) ||
        typeof row["id"] !== "string" ||
        !row["id"] ||
        row["id"].length > 200
      ) {
        remaining = 0;
        return;
      }
      const title = row["title"];
      shown.push({
        id: row["id"],
        ...(typeof title === "string" && { title: title.slice(0, 200) }),
      });
      remaining--;
    }
    if (shown.length) groups.push(shown);
  }
  function visit(block: unknown): void {
    if (!remaining || !isRecord(block)) return;
    switch (block["type"]) {
      case "detail":
        visit(block["master"]);
        break;
      case "columns":
        blocks(block["primary"]);
        blocks(block["aside"]);
        break;
      case "card":
        blocks(block["blocks"]);
        break;
      case "matrix": {
        const cells = block["cells"];
        if (Array.isArray(cells))
          for (const cell of cells) if (isRecord(cell)) items(cell["items"]);
        break;
      }
      case "month": {
        const rows = block["items"];
        if (!Array.isArray(rows)) break;
        const days = new Map<string, unknown[]>();
        for (const row of rows) {
          if (!isRecord(row) || typeof row["day"] !== "string") return;
          const day = row["day"];
          const group = days.get(day) ?? [];
          group.push(row);
          days.set(day, group);
        }
        for (const day of [...days.keys()].sort()) items(days.get(day));
        break;
      }
      case "list":
        items(block["items"]);
        break;
    }
  }
  function blocks(value: unknown): void {
    if (Array.isArray(value)) value.forEach(visit);
  }
  const view = isRecord(data) ? data["view"] : null;
  if (isRecord(view)) blocks(view["blocks"]);
  return groups;
}

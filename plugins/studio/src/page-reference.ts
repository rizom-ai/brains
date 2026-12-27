import { sha256Hex } from "@brains/utils/hash";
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

/** Preserve separate lists/columns. Never inspect action inputs, detail text or links as records. */
export function pageOrder(data: unknown): string[][] {
  const groups: string[][] = [];
  let remaining = 40;
  function items(rows: unknown): void {
    if (!Array.isArray(rows) || !rows.length) return;
    const ids: string[] = [];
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
      ids.push(row["id"]);
      remaining--;
    }
    if (ids.length) groups.push(ids);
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

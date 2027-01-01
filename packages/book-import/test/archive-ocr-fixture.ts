import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function fixture(): Promise<string> {
  return readFile(
    join(import.meta.dir, "fixtures", "archive-ocr-gw.html"),
    "utf8",
  );
}

export const work = {
  item: "freud-1940-gw-13",
  title: "Jenseits des Lustprinzips",
  citation: "GW XIII",
  firstPage: 3,
  lastPage: 10,
} as const;

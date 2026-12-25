import type { UnwrittenFile } from "@brains/entity-placement";

/** Why a file still being written, as during a git pull, is not imported. */
export function getImportContentSkipMessage(reason: UnwrittenFile): string {
  switch (reason) {
    case "empty-content":
      return "Skipping file with empty content (likely mid-write)";
    case "empty-frontmatter":
      return "Skipping file with empty frontmatter (likely mid-write)";
  }
}

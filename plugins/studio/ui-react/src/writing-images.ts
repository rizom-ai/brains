import { createContext, useContext, type Context } from "react";
import type { EntityDetail, WritingImage } from "./api-types";
import { studioPrincipalId } from "./ui-utils";

/** A file is created immediately, independently of the next document save. */
export const ImageWriting: Context<WritingImage | undefined> = createContext<
  WritingImage | undefined
>(undefined);
export function useImageWriting(): WritingImage | undefined {
  return useContext(ImageWriting);
}

export function writingImage(
  entityType: string,
  saved: EntityDetail | undefined,
  draft: Record<string, unknown>,
): WritingImage {
  const original = saved?.frontmatter["visibility"];
  const next = draft["visibility"] ?? original;
  // An unsaved widening is not permission to widen the upload. The server
  // checks the stored audience again in case another writer changed it.
  return {
    principal: studioPrincipalId() ?? "",
    entityType,
    ...(saved && { id: saved.id }),
    visibility:
      original === "restricted" || next === "restricted"
        ? "restricted"
        : original === "shared" || next === "shared"
          ? "shared"
          : next === "public"
            ? "public"
            : "restricted",
    group:
      Boolean(draft["forGroup"]) || Boolean(saved?.frontmatter["forGroup"]),
  };
}

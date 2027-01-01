import { useMemo } from "react";
import { parseWikiTarget } from "@brains/utils/wiki-link";
import {
  imageWordsFromFile,
  type BodyImageSource,
  type BodyImageUploadHost,
} from "./body-images";
import type { LinkableEntry } from "./body-link-picker";
import { openOtherBrainEntry, studioCopyHref } from "./entry-link-open";
import { uploadImage } from "./mutations";
import type { WritingImage } from "./api-types";
import { useStudioApi } from "./studio-api-context";
import { useStudioNotice } from "./studio-notices";
import { getStudioRouterBasePath } from "./studio-router";
import { studioEntityPath } from "../../src/studio-paths";

export interface BodyLinks {
  findEntries: (query: string) => Promise<LinkableEntry[]>;
  open: (target: string) => void;
}

/**
 * Links to entries: found by Studio's search, opened in place. A short
 * [[id]], as Obsidian users type it, is found by its id.
 */
export function useBodyLinks(
  openEntity: (entityId: string, entityType: string) => void,
): BodyLinks {
  const api = useStudioApi();
  return useMemo(() => {
    const entriesFor = (query: string): Promise<LinkableEntry[]> =>
      api.fetchLinkEntries(query).then((palette) =>
        (palette.groups.find((group) => group.id === "entries")?.items ?? [])
          .map((item) => {
            const split = item.id.indexOf(":");
            return {
              type: item.id.slice(0, split),
              id: item.id.slice(split + 1),
              title: item.title,
              typeLabel: item.sub ?? "",
            };
          })
          .filter((entry) => entry.type && entry.id),
      );
    return {
      findEntries: entriesFor,
      open: (target: string): void => {
        const { brain, type, id } = parseWikiTarget(target);
        // Another brain's entry: its copy here, its page or its text, in a new tab.
        if (brain !== undefined) {
          void openOtherBrainEntry(target, {
            openTab: () => window.open("about:blank", "_blank"),
            resolve: (address) => api.resolveEntryLink(address),
            copyHref: studioCopyHref,
          });
          return;
        }
        if (type) {
          openEntity(id, type);
          return;
        }
        void entriesFor(id).then((entries) => {
          const found = entries.find((entry) => entry.id === id);
          if (found) openEntity(found.id, found.type);
        });
      },
    };
  }, [api, openEntity]);
}

/** The brain's images, newest first, and upload: to add images to the writing. */
export function useBodyImages(writing: WritingImage): BodyImageSource {
  const api = useStudioApi();
  return useMemo(
    (): BodyImageSource => ({
      library: () =>
        api.media
          .fetchImageLibrary({ offset: 0, limit: 12 })
          .then(({ images }) =>
            images.map((image) => ({
              id: image.id,
              alt: image.alt,
              title: image.title,
            })),
          ),
      upload: (file) =>
        uploadImage(api, file, writing).then(({ entityId }) => ({
          id: entityId,
          alt: imageWordsFromFile(file.name),
        })),
    }),
    [api, writing],
  );
}

/** Says that images did not reach the entry they were pasted in. */
export function useImagesLeftNotice(entry: {
  entityType: string;
  /** None while the entry is new. */
  entityId: string | null;
  title: string;
}): BodyImageUploadHost["left"] {
  const say = useStudioNotice();
  const { entityType, entityId, title } = entry;
  return (files) => {
    const names = files.map(({ name }) => name).join(", ");
    const one = files.length === 1;
    const kept = files.flatMap(({ name, image }) => (image ? [name] : []));
    say({
      message: [
        `${names} ${one ? "was" : "were"} not added to “${title}”: you left before ${one ? "it was" : "they were"} uploaded.`,
        ...(kept.length === files.length
          ? [`${one ? "It is" : "They are"} among your images.`]
          : kept.length > 0
            ? [`Among your images: ${kept.join(", ")}.`]
            : []),
      ].join(" "),
      ...(entityId !== null && {
        link: {
          label: "Open it",
          path: studioEntityPath(
            getStudioRouterBasePath(),
            entityType,
            entityId,
          ),
        },
      }),
    });
  };
}

import type { RouteDefinition } from "@brains/site-composition";
import { getErrorMessage } from "@brains/utils/error";

/** What starting a page's copy in the brain reads and writes. */
export interface StartSectionCopyDeps {
  /** Every route the site builder serves. */
  routes(): RouteDefinition[];
  /** Whether the brain's text is already the only one for a section. */
  isStarted(id: string): Promise<boolean>;
  /** Keep that a section's text is the brain's from now on. */
  remember(id: string): Promise<void>;
  /** Whether the brain has a text for a section, at any visibility. */
  hasText(id: string): Promise<boolean>;
  /** The default as the section's template stores it. Throws when it would
   * not read back as it was. */
  write(template: string, content: unknown): Promise<string>;
  create(id: string, body: string): Promise<void>;
  warn(message: string, context: Record<string, unknown>): void;
}

/**
 * Write the default text of each section on a page whose copy is the
 * brain's, once (docs/plans/site-copy-in-the-brain.md): a section with a text
 * keeps it, and one whose text the owner deleted since is not written again.
 * A default that cannot be written is reported and tried on the next start;
 * until then the build shows the site package's. Returns the sections
 * written.
 */
export async function startSectionCopy(
  deps: StartSectionCopyDeps,
): Promise<string[]> {
  const sections = deps
    .routes()
    .filter((route) => route.copy === "brain")
    .flatMap((route) =>
      route.sections.flatMap((section) =>
        section.template &&
        section.content !== undefined &&
        section.dataQuery === undefined
          ? [
              {
                id: `${route.id}:${section.id}`,
                template: section.template,
                content: section.content,
              },
            ]
          : [],
      ),
    );
  return sections.reduce<Promise<string[]>>(async (previous, section) => {
    const written = await previous;
    try {
      if (await deps.isStarted(section.id)) return written;
      const kept = await deps.hasText(section.id);
      if (!kept)
        await deps.create(
          section.id,
          await deps.write(section.template, section.content),
        );
      await deps.remember(section.id);
      return kept ? written : [...written, section.id];
    } catch (error) {
      deps.warn("Section copy not started in the brain yet", {
        id: section.id,
        template: section.template,
        error: getErrorMessage(error),
      });
      return written;
    }
  }, Promise.resolve([]));
}

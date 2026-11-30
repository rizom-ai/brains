import { homepageChatAvailable } from "@brains/site-atlas";
import { askBoxAvailabilityState } from "@brains/contracts";
import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import { book } from "./book-entity";
import { bookSection } from "./book-section-entity";
import { bookAskDataSource } from "./datasources/book-ask-datasource";
import { bookDataSource } from "./datasources/book-datasource";
import { bookThemeDataSource } from "./datasources/book-theme-datasource";
import { keepBookEpubs } from "./lib/book-epub-keeper";
import {
  keptBookEpub,
  subscribeToBookEpubStaging,
} from "./lib/book-epub-staging";
import { getTemplates } from "./lib/register-templates";

const bookConfigSchema: z.ZodObject<Record<string, never>> = z.object({});

const BOOK_INSTRUCTIONS = [
  'Books (entityType "book") hold an author\'s works; their text is in their sections (entityType "book-section"), whose `section` is their siglum.',
  'When a question concerns the author\'s ideas or texts, search the sections first: system_search with scope { kind: "type", entityType: "book-section" }.',
  "Where sections address the question, ground your answer in them, and cite each section by its siglum and its book's title.",
  "Quote the text verbatim, in the language of the text, even when you answer in another language.",
  "Answer in the language of the question's own sentences, or the language it asks for: a question that quotes another language, or names works in it, is not asked in that language.",
  "When no section addresses the question, still answer as the author would, reasoning from positions his works do hold: say plainly that no passage addresses it directly, and quote or cite only what a section you found contains.",
].join("\n");

/**
 * An author's works as read-only, citable books and sections, which the
 * importer writes through directory-sync: the book and book-section types,
 * the pages a site reads them on, the Ask page's books, a theme traced
 * across them, and each public book's EPUB staged with every site build.
 * Installed under the book class's plugin id, so its templates and data
 * sources keep their `book:` names.
 */
export const bookPackage: ServicePackageDefinition<typeof bookConfigSchema> =
  defineServicePlugin(
    {
      id: "reading",
      config: bookConfigSchema,
      entities: [book, bookSection],
      setup: (context): Record<never, never> => {
        const runtime = serviceRuntime(context);
        for (const [name, template] of Object.entries(getTemplates())) {
          runtime.template(name, template);
        }
        runtime.dataSource(
          // The page and the build ask the same question of the same read.
          bookDataSource(
            async (bookId) =>
              (await keptBookEpub(runtime.entityReads, bookId)) !== undefined,
          ),
        );
        runtime.dataSource(
          bookThemeDataSource(runtime.logger.child("BookThemeDataSource")),
        );
        runtime.dataSource(
          bookAskDataSource(
            {
              // The box is named for whom the site speaks, as on the homepage.
              name: (): string => runtime.identity.getProfile().name,
              // The record Web Chat shares, read in the build's process
              // through the declaration Web Chat writes it through.
              chatAvailable: (build): Promise<boolean> =>
                homepageChatAvailable(
                  build,
                  build.sharedState(askBoxAvailabilityState),
                ),
            },
            runtime.logger.child("BookAskDataSource"),
          ),
        );
        keepBookEpubs(runtime);
        subscribeToBookEpubStaging(runtime, runtime.logger);
        return {};
      },
    },
    { instructions: () => BOOK_INSTRUCTIONS },
  );

export default bookPackage;

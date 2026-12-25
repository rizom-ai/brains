import { generateIdFromText } from "@brains/utils/string-utils";

/** The build's entity reads this loader makes, at the build's own scope. */
export interface ExpertiseReader {
  getEntityTypes(): string[];
  getEntity(request: {
    entityType: string;
    id: string;
  }): Promise<{ id: string } | null>;
}

/** An area of expertise with a topic page; the site builder adds its url. */
export interface ExpertisePage {
  subject: string;
  id: string;
  entityType: "topic";
  content: "";
  metadata: { slug: string };
}

/**
 * The areas of expertise the site has a topic page for, matched as topics
 * are named: by the id their title gives. The rest have nowhere to link to.
 */
export async function loadExpertisePages(
  entityService: ExpertiseReader,
  expertise: readonly string[],
): Promise<ExpertisePage[]> {
  if (!entityService.getEntityTypes().includes("topic")) return [];
  const pages = await Promise.all(
    expertise.map(async (subject): Promise<ExpertisePage[]> => {
      const topic = await entityService.getEntity({
        entityType: "topic",
        id: generateIdFromText(subject),
      });
      if (!topic) return [];
      const { id } = topic;
      return [
        {
          subject,
          id,
          entityType: "topic",
          content: "",
          metadata: { slug: id },
        },
      ];
    }),
  );
  return pages.flat();
}

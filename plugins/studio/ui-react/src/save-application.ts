import { audienceField, type StudioApi, type EntityDetail } from "./api";

/** Two authorized Library writes. Never repeat the first write to repair the second. */
export async function saveApplication(
  api: Pick<StudioApi, "createEntity" | "updateEntity">,
  call: Pick<
    EntityDetail,
    | "id"
    | "entityType"
    | "frontmatter"
    | "contentHash"
    | "body"
    | "audience"
    | "audienceUnknown"
    | "frozen"
  >,
  fields: Record<string, unknown>,
  body: string,
  slug: string,
  current: () => boolean,
): Promise<"blocked" | "uncertain" | "unlinked" | "linked"> {
  const links = call.frontmatter["applications"] ?? [];
  if (
    call.entityType !== "opportunity" ||
    call.audienceUnknown ||
    call.frozen ||
    call.frontmatter["visibility"] !== "restricted" ||
    !["watch", "in", "drafting"].includes(String(call.frontmatter["status"])) ||
    !Array.isArray(links) ||
    !links.every((link) => typeof link === "string") ||
    !body.trim() ||
    !current()
  )
    return "blocked";
  let created = false;
  try {
    const note = await api.createEntity({
      entityType: "note",
      idPath: [slug],
      frontmatter: {
        title: `Application · ${String(call.frontmatter["title"] ?? call.id)}`,
        visibility: "restricted",
      },
      body,
    });
    if (note.entityId !== slug) return "uncertain";
    created = true;
    if (!current()) return "unlinked";
    const result = await api.updateEntity({
      entityType: "opportunity",
      id: call.id,
      baseContentHash: call.contentHash,
      body: call.body,
      frontmatter: { ...fields, applications: [...links, `note/${slug}`] },
      ...audienceField(undefined, call.audience),
    });
    return result.entityId === call.id && result.skipped === false
      ? "linked"
      : "unlinked";
  } catch {
    // A lost receipt is not proof of failure. Keep the exact address for inspection.
    return created ? "unlinked" : "uncertain";
  }
}

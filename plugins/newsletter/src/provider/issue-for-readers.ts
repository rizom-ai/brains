import { siteEntryLinksContract } from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import { entityPageUrl } from "@brains/site-composition";
import { formatEntryAddress } from "@brains/utils/entry-address";
import { readdressMarkdown } from "@brains/utils/markdown-mail";
import { parseWikiTarget } from "@brains/utils/wiki-link";
import { decoded, pictureAddress } from "./pictures";

export type IssueRuntime = Pick<
  ServiceRuntime,
  "entityReads" | "entityDisplay" | "siteUrl" | "messaging" | "logger"
>;

/** An entry as its address in a body names it: `entity://<type>/<id>`. */
const ENTRY = /^entity:\/\/([^/]+)\/(.+)$/u;

/**
 * An issue's body with every address one that works in a mail: its links to
 * entries lead to their pages on the site, and its pictures and the site's
 * own pages have their full address. What has no address a reader can open,
 * such as a draft or a picture that is not public, is there by its words.
 */
export function issueForReaders(
  markdown: string,
  runtime: IssueRuntime,
): Promise<string> {
  return readdressMarkdown(markdown, async (address, kind) => {
    if (kind === "entry") return entryPage(address, runtime);
    const [, type, id] = ENTRY.exec(address) ?? [];
    if (type && id) {
      if (kind === "link") return entryPage(`${type}/${decoded(id)}`, runtime);
      const picture =
        type === "image"
          ? await pictureAddress(runtime, decoded(id))
          : undefined;
      if (!picture)
        runtime.logger.warn("A picture is left out of this issue", {
          picture: address,
        });
      return picture;
    }
    // Mail clients show no picture that is written out in the mail itself.
    if (address.startsWith("data:")) return undefined;
    return address.startsWith("/") && !address.startsWith("//")
      ? runtime.siteUrl && new URL(address, runtime.siteUrl).href
      : address;
  });
}

/**
 * The page of a link's entry, as the site's own links find it: a short name
 * counts only when one entry with a page has it, and another brain's entry
 * has the page that brain gave for it.
 */
async function entryPage(
  target: string,
  { entityReads, entityDisplay, siteUrl, messaging }: IssueRuntime,
): Promise<string | undefined> {
  const { brain, type, id } = parseWikiTarget(target);
  if (brain !== undefined) {
    if (type === undefined) return undefined;
    const given = await messaging.gather(siteEntryLinksContract, {});
    const pages = given.status === "answered" ? given.answers : [];
    const address = formatEntryAddress({ brain, type, id });
    return pages.map((page) => page[address]).find(Boolean);
  }
  const types = type ? [type] : Object.keys(entityDisplay ?? {});
  const pages = await Promise.all(
    types
      .filter((entityType) => entityReads.hasEntityType(entityType))
      .map(async (entityType) => {
        const entry = await entityReads.getEntityRaw({
          entityType,
          id,
          publishedOnly: true,
        });
        return entry ? entityPageUrl(entityDisplay, siteUrl, entry) : undefined;
      }),
  );
  const [page, another] = pages.filter((each) => each !== undefined);
  return another ? undefined : page;
}

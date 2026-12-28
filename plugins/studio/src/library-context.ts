import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type { RoomVault } from "./room-vault";
import { studioCollectionQuerySchema } from "./collection-query";
import { libraryViewMode } from "./library-view-contract";

export interface LibraryContext {
  provider: string;
  entityType: string;
  mode: z.output<typeof libraryViewMode> | "list";
  query: z.output<typeof studioCollectionQuerySchema>;
}
export const librarySelectionSchema: z.ZodType<LibraryContext> = z.strictObject(
  {
    provider: z.string().min(1).max(160),
    entityType: z.string().min(1).max(100),
    mode: libraryViewMode.or(z.literal("list")),
    query: studioCollectionQuerySchema.strict(),
  },
);
const history = z
  .array(
    z.strictObject({
      id: z.uuid(),
      expires: z.number(),
      selection: librarySelectionSchema,
    }),
  )
  .max(20);
interface Owner {
  userId: string;
  personId: string;
}
/** One sealed, bounded set of query locators per account. No records, titles or chat text. */
export class LibraryContexts {
  private readonly vault: RoomVault;
  private readonly now: () => number;
  constructor(vault: RoomVault, now: () => number = Date.now) {
    this.vault = vault;
    this.now = now;
  }
  private key(owner: Owner): string {
    return `library:${sha256Hex(JSON.stringify([owner.personId, owner.userId]))}`;
  }
  async save(owner: Owner, input: unknown): Promise<string> {
    const value = librarySelectionSchema.parse(input);
    const key = this.key(owner);
    const { data, token } = await this.vault.read(key, history);
    const now = this.now();
    const id = crypto.randomUUID();
    const entries = [
      { id, expires: now + 86400000, selection: value },
      ...(data ?? []).filter((entry) => entry.expires > now).slice(0, 19),
    ];
    if (!(await this.vault.replace(key, token, entries)))
      throw Error("Another selection was opened. Try again.");
    return id;
  }
  async resolve(owner: Owner, id: string): Promise<LibraryContext | null> {
    const { data } = await this.vault.read(this.key(owner), history);
    return (
      data?.find((entry) => entry.id === id && entry.expires > this.now())
        ?.selection ?? null
    );
  }
}

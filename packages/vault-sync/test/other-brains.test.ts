import { afterEach, describe, expect, it } from "bun:test";
import { connect, fresh, type Synced } from "../src/test";

let synced: Synced | undefined;
afterEach(async () => synced?.brain.close());

const PRICING = "---\ntitle: Pricing\n---\nWhat we charge.\n";
const COPY = "@peer.example/note/pricing.md";

/** A vault connected to a brain that holds a copy of a peer's entry. */
async function withCopy(): Promise<Synced> {
  synced = await fresh();
  await synced.brain.write("note", "tea", "# Tea\n");
  await synced.brain.takeCopy("@peer.example/note/pricing", PRICING);
  await connect(synced);
  return synced;
}

/** Whether the vault sent anything to the brain under another brain's folder. */
function wroteUnderOtherBrain(current: Synced): boolean {
  return current.brain.requests.some((request) =>
    /^(PUT|DELETE|MOVE) \/dav\/@/.test(request),
  );
}

describe("another brain's entries in the vault", () => {
  it("are synced in at their addresses, read-only, a link to one being its path", async () => {
    const current = await withCopy();

    expect(current.vault.text(COPY)).toBe(PRICING);
    expect(await current.vault.listFiles()).toEqual([COPY, "tea.md"]);
  });

  it("are put back as the brain holds them when edited, deleted or added to here, and nothing is sent", async () => {
    const current = await withCopy();
    await current.vault.write(
      COPY,
      new TextEncoder().encode("---\ntitle: Pricing\n---\nMine now.\n"),
    );
    await current.vault.write(
      "@peer.example/note/new.md",
      new TextEncoder().encode("# New\n"),
    );

    const edited = await current.engine.sync();

    expect(current.vault.text(COPY)).toBe(PRICING);
    expect(edited.localOnly.map(({ path }) => path)).toEqual([
      "@peer.example/note/new.md",
    ]);
    await current.vault.trash(COPY);
    await current.engine.sync();
    expect(current.vault.text(COPY)).toBe(PRICING);
    expect(wroteUnderOtherBrain(current)).toBe(false);
  });

  it("follow the brain: a copy it refreshes, and one whose owner stopped sharing it", async () => {
    const current = await withCopy();
    const changed = "---\ntitle: Pricing\n---\nWhat we charge now.\n";

    await current.brain.takeCopy("@peer.example/note/pricing", changed);
    await current.engine.syncTypes(["@"]);
    expect(current.vault.text(COPY)).toBe(changed);

    await current.brain.takeCopy("@peer.example/note/pricing", "", "withdrawn");
    await current.engine.sync();
    expect(await current.vault.listFiles()).toEqual(["tea.md"]);
  });
});

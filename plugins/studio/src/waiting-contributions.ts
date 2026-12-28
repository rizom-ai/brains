import type { StudioWorkspaceAttention } from "@brains/sdk/internal/service-runtime";

interface Counted {
  readonly contribution: { readonly pluginId: string };
  readonly attention: number;
  readonly failed: boolean;
  readonly data?:
    | {
        readonly digest?:
          { readonly attentionInInbox?: string | undefined } | undefined;
      }
    | undefined;
}

/**
 * The widgets Home lists: those with something waiting that no page says for
 * itself, and that the person's Inbox does not already count.
 */
export function waitingContributions<T extends Counted>(input: {
  readonly contributions: readonly T[];
  readonly pluginsWithAttention: ReadonlySet<string>;
  readonly workspaceAttention: readonly StudioWorkspaceAttention[];
}): T[] {
  const inInbox = new Set(
    input.workspaceAttention.flatMap(({ items }) =>
      items.flatMap(({ inboxSources }) => inboxSources ?? []),
    ),
  );
  return input.contributions.filter(
    ({ contribution, attention, failed, data }) => {
      if (input.pluginsWithAttention.has(contribution.pluginId)) return false;
      if (failed) return true;
      const source = data?.digest?.attentionInInbox;
      return attention > 0 && !(source && inInbox.has(source));
    },
  );
}

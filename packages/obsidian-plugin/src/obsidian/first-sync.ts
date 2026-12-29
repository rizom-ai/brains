import type { FirstSyncPlan } from "@brains/vault-sync";

/**
 * A warning for the first sync of a vault that already holds files of its
 * own, which go to the brain: the plugin is often turned on in the vault that
 * happens to be open. Nothing for an empty vault, or one that holds only the
 * brain's files.
 */
export function ownFilesWarning(plan: FirstSyncPlan): string | undefined {
  const own = plan.upload.length + plan.replace.length;
  if (own === 0) return undefined;
  const files = own === 1 ? "1 file" : `${own} files`;
  return `This vault already holds ${files} of its own, and they go to your brain, where they become entries. If this vault is for something else, choose Not now, make a new, empty vault for your brain, and turn the plugin on there.`;
}

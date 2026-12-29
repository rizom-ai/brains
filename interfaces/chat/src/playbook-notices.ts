import type { PlaybookProgress } from "@brains/contracts";

// Playbook authors control headings, not platform formatting or mentions.
function label(text: string): string {
  return text
    .replace(/[<>@*_~`|[\]\\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 96);
}

/** Thread-local transition notices, not a second source of run state. */
export class PlaybookNotices {
  private readonly last = new Map<string, string>();

  clear(): void {
    this.last.clear();
  }

  change(
    conversationId: string,
    progress: PlaybookProgress | null,
  ): string | undefined {
    if (!progress) {
      this.last.delete(conversationId);
      return undefined;
    }
    const key = JSON.stringify([
      progress.runId,
      progress.currentState,
      progress.completed,
    ]);
    const previous = this.last.get(conversationId);
    if (previous === key) return undefined;
    // An unrelated reply after a restart must not resurrect an old completion.
    if (progress.completed && !previous) return undefined;
    this.last.delete(conversationId);
    this.last.set(conversationId, key);
    if (this.last.size > 1000)
      this.last.delete(this.last.keys().next().value ?? "");
    const title = label(progress.title);
    if (progress.completed) return `✓ ${title} · Complete`;
    const index = progress.steps.findIndex(
      (step) => step.id === progress.currentState,
    );
    const step = progress.steps[index];
    if (!step) return undefined;
    return [
      title,
      progress.linear ? `${index + 1}/${progress.steps.length}` : undefined,
      label(step.title),
      progress.canSkip ? "Optional — say “skip”" : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
  }
}

/** A theme pass reasons are grouped under, and how many records it holds. */
export interface PassTheme {
  readonly theme: string;
  readonly count: number;
}

/** The themes passed records are grouped under, and how many are not yet. */
export interface PassThemes {
  /** Most used first, then by name. */
  readonly themes: readonly PassTheme[];
  /** Passed records with no theme yet. */
  readonly ungrouped: number;
}

const keyOf = (theme: string): string =>
  theme.trim().replace(/\s+/g, " ").toLowerCase();

/** The passed records' themes with their counts; a theme in another case is the same one. */
export function passThemes(
  records: readonly {
    readonly metadata: { readonly passedTheme?: string | undefined };
  }[],
): PassThemes {
  const themed = records.flatMap((record) => {
    const theme = record.metadata.passedTheme?.trim();
    return theme ? [theme] : [];
  });
  const counted = themed.reduce((counts, theme) => {
    const key = keyOf(theme);
    const seen = counts.get(key);
    return counts.set(key, {
      theme: seen?.theme ?? theme.replace(/\s+/g, " "),
      count: (seen?.count ?? 0) + 1,
    });
  }, new Map<string, PassTheme>());
  return {
    themes: [...counted.values()].sort(
      (a, b) => b.count - a.count || a.theme.localeCompare(b.theme),
    ),
    ungrouped: records.length - themed.length,
  };
}

/**
 * The theme to store for a proposed one: an existing theme it names, in
 * whatever case, or the proposal itself in sentence case.
 */
export function matchTheme(
  proposed: string,
  existing: readonly string[],
): string {
  const written = proposed.trim().replace(/\s+/g, " ");
  const same = existing.find((theme) => keyOf(theme) === keyOf(written));
  return same ?? `${written.charAt(0).toUpperCase()}${written.slice(1)}`;
}

import type { JSX } from "react";

export interface SectionHeaderProps {
  /** Section title (renders as h2). */
  title: string;
  /** Mono caps prefix shown above the title (e.g. "01"). */
  number?: string | undefined;
  /** Italic Fraunces subtitle shown beneath the title. */
  blurb?: string | undefined;
  /**
   * Visual variant.
   * - `editorial` (default): mono number, large Fraunces title, italic blurb.
   * - `compact`: small uppercase tracked label (matches the previous stacked
   *   `ContentList` heading).
   */
  variant?: "editorial" | "compact";
}

/**
 * Editorial section header. Pair with {@link ContentList} (or arbitrary body
 * content) to compose a section, e.g. an editorial homepage row that splits
 * the header column from the items column in its own grid.
 */
export const SectionHeader = ({
  title,
  number,
  blurb,
  variant = "editorial",
}: SectionHeaderProps): JSX.Element => {
  if (variant === "compact") {
    return (
      <h2 className="text-sm tracking-widest uppercase text-theme-muted mb-8">
        {title}
      </h2>
    );
  }

  return (
    <header>
      {number !== undefined && (
        <span className="block font-mono text-[0.7rem] font-medium uppercase tracking-[0.22em] text-accent-text mb-[0.85rem]">
          {number}
        </span>
      )}
      <h2 className="font-heading font-normal text-heading leading-[1.05] tracking-[-0.015em] text-[clamp(1.75rem,2.6vw,2.1rem)] [font-variation-settings:'opsz'_48,'SOFT'_30]">
        {title}
      </h2>
      {blurb !== undefined && (
        <p className="font-heading italic font-light text-[0.95rem] leading-[1.5] text-theme-light mt-3 max-w-[22ch] [font-variation-settings:'opsz'_18,'SOFT'_50]">
          {blurb}
        </p>
      )}
    </header>
  );
};

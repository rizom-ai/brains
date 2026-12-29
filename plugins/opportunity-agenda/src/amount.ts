import { z } from "@brains/utils/zod";

/**
 * Amounts are written by people ("€60k", "≤ €50k", "€2.5k/month", "6 months
 * stipend"). The overview sums only those that read, unambiguously, as one
 * sum of money: a currency, a number, an optional thousand or million, and
 * nothing else. Ranges, bounds, rates and anything added on are not a sum.
 */

const currencySchema: z.ZodEnum<{ EUR: "EUR"; USD: "USD"; GBP: "GBP" }> =
  z.enum(["EUR", "USD", "GBP"]);
type Currency = z.output<typeof currencySchema>;

export const parsedAmountSchema: z.ZodObject<{
  currency: typeof currencySchema;
  value: z.ZodNumber;
}> = z.object({
  currency: currencySchema,
  value: z.number().positive(),
});
export type ParsedAmount = z.output<typeof parsedAmountSchema>;

const SYMBOLS: Record<Currency, string> = { EUR: "€", USD: "$", GBP: "£" };

function currencyOf(written: string | undefined): Currency | undefined {
  if (written === undefined) return undefined;
  const upper = written.toUpperCase();
  const bySymbol = currencySchema.options.find(
    (currency) => SYMBOLS[currency] === written,
  );
  const byCode = currencySchema.safeParse(upper);
  return bySymbol ?? (byCode.success ? byCode.data : undefined);
}

const MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  m: 1_000_000,
  mn: 1_000_000,
  mln: 1_000_000,
  million: 1_000_000,
};

const CURRENCY = String.raw`[€$£]|EUR|USD|GBP`;
const NUMBER = String.raw`\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+|\d+(?:\.\d+)?`;
const SCALE = String.raw`k|mln|mn|million|m`;

/** One currency before or after one number, an optional scale, nothing else. */
const AMOUNT = new RegExp(
  String.raw`^(?:(${CURRENCY})\s*)?(${NUMBER})\s*(${SCALE})?(?:\s*(${CURRENCY}))?$`,
  "i",
);

/** The number as written: commas group thousands; so do dots, unless scaled. */
function numberOf(written: string, scaled: boolean): number {
  if (written.includes(",")) return Number(written.replaceAll(",", ""));
  if (!scaled && /^\d{1,3}(?:\.\d{3})+$/.test(written)) {
    return Number(written.replaceAll(".", ""));
  }
  return Number(written);
}

/** The amount as one sum of money, or nothing when it is not that. */
export function parseAmount(written: string): ParsedAmount | undefined {
  const match = AMOUNT.exec(written.trim().replace(/\.$/, ""));
  if (!match) return undefined;
  const [, before, digits = "", scale, after] = match;
  // Exactly one currency, before or after.
  if ((before === undefined) === (after === undefined)) return undefined;
  const currency = currencyOf(before ?? after);
  const multiplier =
    scale === undefined ? 1 : (MULTIPLIERS[scale.toLowerCase()] ?? 0);
  const parsed = parsedAmountSchema.safeParse({
    currency,
    value: Math.round(numberOf(digits, scale !== undefined) * multiplier),
  });
  return parsed.success ? parsed.data : undefined;
}

export interface AmountSums {
  /** One sum per currency, the largest first. */
  readonly sums: readonly ParsedAmount[];
  /** Amounts written that do not read as one sum. */
  readonly unclear: number;
  /** Records with no amount written. */
  readonly missing: number;
}

/** The amounts summed per currency, never mixing currencies. */
export function sumAmounts(
  amounts: readonly (string | undefined)[],
): AmountSums {
  const parsed = amounts.map((amount) =>
    amount === undefined || amount.trim() === ""
      ? ("missing" as const)
      : (parseAmount(amount) ?? ("unclear" as const)),
  );
  const read = parsed.filter(
    (amount): amount is ParsedAmount => typeof amount === "object",
  );
  const sums = currencySchema.options
    .flatMap((currency): ParsedAmount[] => {
      const of = read.filter((amount) => amount.currency === currency);
      return of.length > 0
        ? [
            {
              currency,
              value: of.reduce((total, amount) => total + amount.value, 0),
            },
          ]
        : [];
    })
    .sort((a, b) => b.value - a.value);
  return {
    sums,
    unclear: parsed.filter((amount) => amount === "unclear").length,
    missing: parsed.filter((amount) => amount === "missing").length,
  };
}

function trimmed(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** A sum as people write it: "€60k", "€4.25M". */
export function formatAmount(amount: {
  readonly currency: Currency;
  readonly value: number;
}): string {
  const symbol = SYMBOLS[amount.currency];
  if (amount.value >= 1_000_000) {
    return `${symbol}${trimmed(amount.value / 1_000_000)}M`;
  }
  if (amount.value >= 1_000)
    return `${symbol}${trimmed(amount.value / 1_000)}k`;
  return `${symbol}${trimmed(amount.value)}`;
}

const DEFAULT_MAX_LENGTH = 2000;

/**
 * Split a message into chunks that fit within a UTF-16 code unit limit.
 * Throws if the limit is invalid or a single code point cannot fit.
 * Useful for chat platforms with message length restrictions (Discord, Slack, etc.).
 *
 * Strategy:
 * 1. If under limit, return as-is
 * 2. Split into blocks (paragraphs), treating fenced code blocks as atomic
 * 3. Greedily accumulate blocks into chunks
 * 4. If a single block exceeds the limit, split at line then word boundaries
 */
export function chunkMessage(
  message: string,
  maxLength: number = DEFAULT_MAX_LENGTH,
): string[] {
  if (!Number.isSafeInteger(maxLength) || maxLength < 1) {
    throw new RangeError("maxLength must be a positive safe integer");
  }
  if (message.length <= maxLength) {
    return [message];
  }

  const chunks: string[] = [];

  // At each boundary, emit complete chunks and return the last fragment so
  // the caller can still fit the next paragraph, line or word beside it.
  function pack(
    parts: string[],
    separator: string,
    splitOversized: (part: string) => string,
  ): string {
    let current = "";
    for (const part of parts) {
      const sep = current ? separator : "";
      if (current.length + sep.length + part.length <= maxLength) {
        current += sep + part;
      } else {
        if (current) chunks.push(current);
        current = part.length <= maxLength ? part : splitOversized(part);
      }
    }
    return current;
  }

  const splitLine = (line: string): string =>
    pack(line.split(" "), " ", (word) => splitWord(word, maxLength, chunks));
  const splitBlock = (block: string): string =>
    pack(block.split("\n"), "\n", splitLine);
  const last = pack(splitIntoBlocks(message), "\n\n", splitBlock);
  if (last) chunks.push(last);
  return chunks;
}

/** Emit full slices, leaving the last one available for the next word. */
function splitWord(word: string, maxLength: number, chunks: string[]): string {
  let start = 0;
  while (word.length - start > maxLength) {
    let end = start + maxLength;
    // If the last unit starts a surrogate pair, move both to the next chunk.
    if ((word.codePointAt(end - 1) ?? 0) > 0xffff) end--;
    if (end === start) {
      throw new RangeError("maxLength is too small for a single code point");
    }
    chunks.push(word.slice(start, end));
    start = end;
  }
  return word.slice(start);
}

/**
 * Split message into blocks at paragraph boundaries (\n\n),
 * treating fenced code blocks (```) as atomic units.
 */
function splitIntoBlocks(message: string): string[] {
  const blocks: string[] = [];
  const lines = message.split("\n");
  let current = "";
  let inCodeBlock = false;

  for (const line of lines) {
    if (line.startsWith("```")) {
      inCodeBlock = !inCodeBlock;
    }

    if (!inCodeBlock && line === "" && current) {
      blocks.push(current);
      current = "";
      continue;
    }

    current += (current ? "\n" : "") + line;
  }

  if (current) {
    blocks.push(current);
  }

  return blocks;
}

const BLANK = /[\t\n\r ]*/y;
/** Up to the next character that matters to the shape of a value. */
const PLAIN = /[^"[\]{},]*/y;

/**
 * Reads a JSON text one member at a time, for an answer too large to hold
 * parsed: only the values asked for become objects.
 */
export class JsonReader {
  private readonly text: string;
  private at = 0;

  constructor(text: string) {
    this.text = text;
  }

  /**
   * The names in the object that comes next. Take each member's value, with
   * one of the methods here, before asking for the next name.
   */
  *members(): Generator<string, void, undefined> {
    this.expect("{");
    if (this.passed("}")) return;
    do {
      yield this.name();
    } while (this.passed(","));
    this.expect("}");
  }

  /** The value that comes next, whole. */
  value(): unknown {
    this.passBlank();
    const start = this.at;
    this.skip();
    return JSON.parse(this.text.slice(start, this.at));
  }

  /** Pass over the value that comes next. */
  skip(): void {
    this.passBlank();
    let depth = 0;
    do {
      const character = this.text[this.at];
      if (character === undefined) throw new SyntaxError("The JSON ends early");
      if (character === '"') this.passString();
      else if (character === "{" || character === "[") {
        depth += 1;
        this.at += 1;
      } else if (character === "}" || character === "]") {
        depth -= 1;
        this.at += 1;
      } else if (character === ",") this.at += 1;
      else this.pass(PLAIN);
      if (depth > 0) this.pass(PLAIN);
    } while (depth > 0);
    if (depth < 0) throw new SyntaxError("A JSON value is missing");
  }

  private name(): string {
    this.passBlank();
    const start = this.at;
    this.passString();
    const name: unknown = JSON.parse(this.text.slice(start, this.at));
    this.expect(":");
    return String(name);
  }

  private passString(): void {
    if (this.text[this.at] !== '"') {
      throw new SyntaxError("A JSON string is missing");
    }
    let end = this.at;
    do {
      end = this.text.indexOf('"', end + 1);
      if (end < 0) throw new SyntaxError("The JSON ends early");
    } while (this.isEscaped(end));
    this.at = end + 1;
  }

  /** Whether an odd number of backslashes comes right before this place. */
  private isEscaped(place: number): boolean {
    let first = place;
    while (this.text[first - 1] === "\\") first -= 1;
    return (place - first) % 2 === 1;
  }

  private expect(character: string): void {
    if (!this.passed(character)) {
      throw new SyntaxError(`The JSON has no "${character}" where one belongs`);
    }
  }

  private passed(character: string): boolean {
    this.passBlank();
    if (this.text[this.at] !== character) return false;
    this.at += 1;
    return true;
  }

  private passBlank(): void {
    this.pass(BLANK);
  }

  private pass(pattern: RegExp): void {
    pattern.lastIndex = this.at;
    pattern.test(this.text);
    this.at = Math.max(this.at, pattern.lastIndex);
  }
}

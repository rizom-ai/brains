import { isIPv6 } from "node:net";

/**
 * What a deploy prints of a server's logs. A workflow log is as public as its
 * repository, and a server's logs hold sign-in links, visitors' addresses and
 * what people wrote:
 *
 * - A brain's log stays on the server, except what the brain itself says
 *   about a start that failed.
 * - Of the proxy's log, only the proxy's own messages: no request.
 * - Everything printed goes through `redact`.
 *
 * `bundle exec kamal setup 2>&1 | bun deploy/scripts/deploy-log.ts`
 */

const REDACTED = "[redacted]";

const SECRET_NAME =
  "\\b[\\w-]*(?:token|secret|password|passwd|credential|(?:api|access|private|encryption)[_-]?key)[\\w-]*[\"']?\\s*";
const ASSIGNED = new RegExp(
  `(${SECRET_NAME}=\\s*)(?:"[^"]*"|'[^']*'|[^\\s"',;&]+)`,
  "gi",
);
const QUOTED = new RegExp(`(${SECRET_NAME}:\\s*)(?:"[^"]*"|'[^']*')`, "gi");

/** A container, a commit or an image: its hash names it and opens nothing. */
const HASH = /^(?:[0-9a-f]{12}|[0-9a-f]{40}|[0-9a-f]{64})$/;

/** Letters and digits that alternate are a key; `text-embedding-3-small` is a name. */
function withoutKey(run: string): string {
  const isKey = run
    .split(/[_-]/)
    .some(
      (part) =>
        part.length >= 8 && !HASH.test(part) && /[a-z]\d+[a-z]+\d/i.test(part),
    );
  return isKey ? REDACTED : run;
}

/** A line without the secrets and the personal addresses in it. */
export function redact(line: string): string {
  return line
    .replace(/\/\/[^\s/@"']+@/g, `//${REDACTED}@`)
    .replace(/([?#])[^\s"'<>)]*=[^\s"'<>)]*/g, `$1${REDACTED}`)
    .replace(
      /\b(authorization|(?:set-)?cookie)(["']?\s*[:=]\s*).+/gis,
      `$1$2${REDACTED}`,
    )
    .replace(
      /\b(bearer|basic) +(?=\S*[\d=])[\w.~+/=-]{12,}/gi,
      `$1 ${REDACTED}`,
    )
    .replace(ASSIGNED, `$1${REDACTED}`)
    .replace(QUOTED, `$1${REDACTED}`)
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, REDACTED)
    .replace(
      /[\w-]*[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}[\w-]*/gi,
      REDACTED,
    )
    .replace(/[\w-]{20,}/g, withoutKey)
    .replace(
      /[^\s@<>"'`()[\],:;=/]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?![\p{L}\p{N}-])/gu,
      "[e-mail address]",
    )
    .replace(
      /(?<![\w.-])(?!127\.|0\.0\.0\.0)(?:\d{1,3}\.){3}\d{1,3}(?![\w-]|\.\d)/g,
      "[IP address]",
    )
    .replace(
      /(?<![\w:])[\da-f]*:[\da-f:]*[\da-f](?![\w:])/gi,
      (address: string) =>
        address !== "::1" && isIPv6(address) ? "[IP address]" : address,
    );
}

/** A container's log as `docker logs --timestamps` prints it, after Kamal's level. */
const CONTAINER_LINE =
  /^(?: *[A-Z]+ )?\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+(?:Z|[+-]\d\d:\d\d) ?(.*)$/s;
/** What the brain's loggers write, as text or as JSON. */
const LOGGED = /^(?:\[[\w-]+\] )?(?:\[\d{4}-\d\d-\d\dT|\{")/;
/** What a process of the brain, or its supervisor, prints itself as it gives up. */
const GIVES_UP =
  /^(?:\[(?:migrate|web|worker|git-broker|matrix-devices)\] |Brain .*\b(?:not started|failed|missed|exited|exhausted)\b)/;
/** The values of a failed database query: what people wrote. */
const QUERY_VALUES = /\bparams: .*/s;
const LONGEST_REASON = 300;

const READ_THE_REST =
  'docker logs "$(docker ps --latest --quiet --filter label=role=web)"';

/** The fields of a proxy message that say what the proxy did. */
const PROXY_FIELDS = [
  "time",
  "level",
  "msg",
  "service",
  "target",
  "state",
  "was",
  "error",
];

/** A line of the proxy's log, without the rest: requests, and half a line. */
function proxyMessage(line: string): string[] {
  try {
    const entry: unknown = JSON.parse(line);
    const isRequest =
      typeof entry === "object" &&
      entry !== null &&
      "msg" in entry &&
      entry.msg === "Request";
    return isRequest ? [] : [JSON.stringify(entry, PROXY_FIELDS)];
  } catch {
    // Half a line can be a request cut short, so nothing of it is printed.
    return [];
  }
}

interface DeployLog {
  /** What may be printed of the next line. */
  read(line: string): string[];
  /** What is left to say after the last one. */
  end(): string[];
}

function createDeployLog(): DeployLog {
  // A brain that gives up before it logs anything says only why.
  let givesUp = true;
  let held = 0;

  const end = (): string[] => {
    const note =
      held === 0
        ? []
        : [
            `brain: ${held} other lines of its log stay on the server, as they can hold sign-in links and what people wrote. Read them there: ${READ_THE_REST}`,
          ];
    givesUp = true;
    held = 0;
    return note;
  };

  const readBrain = (line: string): string[] => {
    if (LOGGED.test(line)) givesUp = false;
    else if (GIVES_UP.test(line)) givesUp = true;
    if (!givesUp) {
      held += 1;
      return [];
    }
    if (QUERY_VALUES.test(line)) givesUp = false;
    const reason = redact(line.replace(QUERY_VALUES, "params: [left out]"));
    return reason.trim() === ""
      ? []
      : [`brain: ${reason.slice(0, LONGEST_REASON)}`];
  };

  const read = (line: string): string[] => {
    const ofBrain = CONTAINER_LINE.exec(line)?.[1];
    if (ofBrain !== undefined) return readBrain(ofBrain);
    const printed = line.startsWith('{"time":') ? proxyMessage(line) : [line];
    return [...end(), ...printed.map(redact)];
  };

  return { read, end };
}

if (import.meta.main) {
  const log = createDeployLog();
  const print = (lines: string[]): void =>
    lines.forEach((line) => console.log(line));
  const decoder = new TextDecoder();
  let unfinished = "";
  for await (const chunk of Bun.stdin.stream()) {
    // Only a line feed: a log line can hold every other end of a line.
    const lines = (unfinished + decoder.decode(chunk, { stream: true })).split(
      "\n",
    );
    unfinished = lines.pop() ?? "";
    print(lines.flatMap(log.read));
  }
  print([...(unfinished === "" ? [] : log.read(unfinished)), ...log.end()]);
}

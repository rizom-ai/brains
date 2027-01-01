/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type MouseEvent,
  type ComponentProps,
  type Context,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  CodeBlockCopyButton,
  Streamdown,
  defaultRehypePlugins,
  defaultRemarkPlugins,
  type Components,
} from "streamdown";
import { ConfirmDialog } from "@brains/app-ui-react";
import { StudioEntityImage } from "./studio-entity-image";
import { isRecord } from "@brains/utils/is-record";
import { editorClassName as classes } from "./studio-editor.styles";
import { markdownStyles as s } from "./studio-markdown.styles";
import { typographyStyles } from "./studio-typography.styles";
import { codeTokens } from "./code-tokens";
import { drawDiagram, isDiagram, watchDiagram, type Diagram } from "./diagram";
import { isPlainLinkClick } from "./link-click";
import { WIKI_LINK_MARKER, wikiLinkRemarkPlugin } from "./markdown-wikilinks";
import { getStudioRouterBasePath } from "./studio-router";
import { repeatsTitle } from "../../src/repeated-title";
import { chatSourceLinks, citationTargets } from "./chat-source-links";
import type { CitedSource } from "./chat-mentions";
import { useStudioApi } from "./studio-api-context";

type MarkdownElementProps<Tag extends keyof React.JSX.IntrinsicElements> =
  ComponentProps<Tag> & { node?: unknown };

function sourceText(children: ReactNode): string {
  const source = Array.isArray(children)
    ? children.join("")
    : typeof children === "string"
      ? children
      : String(children ?? "");
  return source.endsWith("\n") ? source.slice(0, -1) : source;
}

/** How diagrams are drawn; a test draws without Mermaid. */
export const DiagramDrawing: Context<(source: string) => Promise<Diagram>> =
  createContext(drawDiagram);

/** An answer still being written changes with every word: wait for a pause. */
const SETTLED_MS = 300;

/** A diagram's picture: undefined until it is known, null when it has none. */
function useDiagram(
  source: string,
  language: string,
): Diagram | null | undefined {
  const [diagram, setDiagram] = useState<Diagram | null>();
  const draw = useContext(DiagramDrawing);
  const wanted = isDiagram(language) && source.trim() !== "";
  useEffect(() => {
    if (!wanted) return undefined;
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      stop = watchDiagram(source, setDiagram, draw);
    }, SETTLED_MS);
    return (): void => {
      clearTimeout(timer);
      stop?.();
    };
  }, [source, wanted, draw]);
  return wanted ? diagram : undefined;
}

function MarkdownCode({
  node: _node,
  className,
  children,
  ...props
}: MarkdownElementProps<"code">): ReactElement {
  const source = sourceText(children);
  const language =
    /(?:^|\s)language-([^\s]+)/.exec(className ?? "")?.[1] ?? "text";
  const lines = useMemo(() => codeTokens(source, language), [source, language]);
  const diagram = useDiagram(source, language);

  return (
    <figure
      {...stylex.props(s.codeBlock)}
      data-language={language}
      data-streamdown="code-block"
    >
      <figcaption
        {...stylex.props(s.codeHeader)}
        data-streamdown="code-block-header"
      >
        <span {...stylex.props(s.codeLanguage)}>
          {diagram === null ? `${language}, cannot be drawn` : language}
        </span>
        <span
          {...stylex.props(s.codeActions)}
          data-streamdown="code-block-actions"
        >
          <CodeBlockCopyButton
            code={source}
            className={stylex.props(s.copyButton).className}
          />
        </span>
      </figcaption>
      <div
        {...stylex.props(s.codeScroller)}
        data-streamdown="code-block-body"
        tabIndex={0}
        role="region"
        aria-label={`${language} ${diagram ? "diagram" : "code"}; scroll horizontally when needed`}
      >
        {diagram ? (
          <img
            {...stylex.props(s.diagram)}
            src={diagram.src}
            width={diagram.width}
            height={diagram.height}
            style={{ minWidth: diagram.least }}
            alt={diagram.title}
          />
        ) : (
          <pre {...stylex.props(s.codePre)}>
            <code {...props} className={classes(className ?? "", s.codeBody)}>
              {lines.map((line, index) => (
                <span {...stylex.props(s.codeLine)} key={index}>
                  <span {...stylex.props(s.lineNumber)} aria-hidden="true">
                    {index + 1}
                  </span>
                  <span>
                    {line.length
                      ? line.map((token, tokenIndex) => (
                          <span
                            {...stylex.props(s[token.kind])}
                            data-code-token={token.kind}
                            key={tokenIndex}
                          >
                            {token.text}
                          </span>
                        ))
                      : "\u200b"}
                  </span>
                </span>
              ))}
            </code>
          </pre>
        )}
      </div>
    </figure>
  );
}

function MarkdownTable({
  node: _node,
  className,
  ...props
}: MarkdownElementProps<"table">): ReactElement {
  return (
    <div
      {...stylex.props(s.tableFrame)}
      data-streamdown="table-wrapper"
      tabIndex={0}
      role="region"
      aria-label="Markdown table; scroll horizontally when needed"
    >
      <table
        {...props}
        className={classes(className ?? "", s.table)}
        data-streamdown="table"
      />
    </div>
  );
}

const ENTITY_IMAGE_PREFIX = "entity://image/";
const PREVIEW_IMAGE_MARKER = "https://studio-entity-image.invalid/?";

/** Only image AST nodes are marked: source text and code examples stay literal.
 * The marker survives normal sanitization but is never used as a network URL. */
function entityImagePreviewPlugin(): (tree: unknown) => void {
  return function visit(node: unknown): void {
    if (!isRecord(node)) return;
    if (
      node["type"] === "image" &&
      typeof node["url"] === "string" &&
      node["url"].startsWith(ENTITY_IMAGE_PREFIX) &&
      node["url"].length > ENTITY_IMAGE_PREFIX.length
    )
      node["url"] =
        `${PREVIEW_IMAGE_MARKER}id=${encodeURIComponent(node["url"].slice(ENTITY_IMAGE_PREFIX.length))}`;
    if (Array.isArray(node["children"])) node["children"].forEach(visit);
  };
}
const previewRemarkPlugins = [
  ...Object.values(defaultRemarkPlugins),
  entityImagePreviewPlugin,
  // Links to entries, [[type/id|words]], open their Studio page.
  wikiLinkRemarkPlugin(getStudioRouterBasePath),
];

function MarkdownImage({
  node: _node,
  className,
  src,
  alt,
  ...props
}: MarkdownElementProps<"img">): ReactElement {
  const imageProps = {
    ...props,
    alt: alt ?? "",
    className: classes(className ?? "", s.image),
    "data-streamdown": "image",
  };
  const imageId =
    typeof src === "string" && src.startsWith(PREVIEW_IMAGE_MARKER)
      ? new URLSearchParams(src.slice(PREVIEW_IMAGE_MARKER.length)).get("id")
      : null;
  return imageId ? (
    <StudioEntityImage {...imageProps} imageId={imageId} />
  ) : (
    <img {...imageProps} src={src} />
  );
}

const EXTERNAL_LINK = /^https?:\/\//i;

/**
 * How a Studio link opens in place where the page provides it, as Chat does;
 * without it a link is an ordinary link.
 */
const StudioLinkNavigation: Context<((href: string) => void) | null> =
  createContext<((href: string) => void) | null>(null);

export const StudioLinkNavigationProvider: typeof StudioLinkNavigation.Provider =
  StudioLinkNavigation.Provider;

export function useStudioLinkNavigation(): ((href: string) => void) | null {
  return useContext(StudioLinkNavigation);
}

/** A native link; leaving Studio for another site asks first. */
function MarkdownLink({
  node: _node,
  className,
  href,
  children,
  ...props
}: MarkdownElementProps<"a">): ReactElement {
  const [pending, setPending] = useState<string | null>(null);
  const titleId = useId();
  const wikiId =
    typeof href === "string" && href.startsWith(WIKI_LINK_MARKER)
      ? decodeURIComponent(href.slice(WIKI_LINK_MARKER.length))
      : null;
  const external =
    wikiId === null && typeof href === "string" && EXTERNAL_LINK.test(href);
  const navigate = useStudioLinkNavigation();
  const api = useStudioApi();
  const confirmFirst = (event: MouseEvent<HTMLAnchorElement>): void => {
    // A short [[id]] names no type: its entry is found when followed.
    if (wikiId !== null) {
      event.preventDefault();
      void api.fetchPalette(wikiId).then((palette) => {
        const item = palette.groups
          .find((group) => group.id === "entries")
          ?.items.find((entry) => entry.id.endsWith(`:${wikiId}`));
        if (!item) return;
        if (navigate) navigate(item.href);
        else window.location.assign(item.href);
      });
      return;
    }
    // A Studio path opens in place where the page offers to.
    if (
      !external &&
      navigate &&
      typeof href === "string" &&
      href.startsWith("/") &&
      isPlainLinkClick(event)
    ) {
      event.preventDefault();
      navigate(href);
      return;
    }
    if (!external || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    setPending(href);
  };
  return (
    <>
      <a
        {...props}
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className={classes(className ?? "", s.link)}
        data-streamdown="link"
        onClick={confirmFirst}
      >
        {children}
      </a>
      {pending && (
        <ConfirmDialog
          mark="↗"
          title="Open this link?"
          titleId={titleId}
          cancelLabel="Stay here"
          confirmLabel="Open link"
          dismissOnOutside
          onCancel={() => setPending(null)}
          onConfirm={() => {
            window.open(pending, "_blank", "noopener,noreferrer");
            setPending(null);
          }}
        >
          <p>It opens in a new tab:</p>
          <p>
            <code>{pending}</code>
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

const structuralComponents: Components = {
  a: MarkdownLink,
  inlineCode: ({ node: _node, className, ...props }) => (
    <code
      {...props}
      data-streamdown="inline-code"
      className={classes(className ?? "", s.code)}
    />
  ),
  pre: ({ children }) =>
    isValidElement<{ className?: string; "data-block"?: string }>(children)
      ? cloneElement(children, { "data-block": "true" })
      : children,
  code: MarkdownCode,
  table: MarkdownTable,
  thead: ({ node: _node, className, ...props }) => (
    <thead {...props} className={classes(className ?? "", s.tableHead)} />
  ),
  tr: ({ node: _node, className, ...props }) => (
    <tr {...props} className={classes(className ?? "", s.tableRow)} />
  ),
  th: ({ node: _node, className, ...props }) => (
    <th
      {...props}
      className={classes(
        className ?? "",
        s.tableHeaderCell,
        typographyStyles.eyebrow,
      )}
      data-streamdown="table-header-cell"
      scope="col"
    />
  ),
  td: ({ node: _node, className, ...props }) => (
    <td
      {...props}
      className={classes(className ?? "", s.tableCell)}
      data-streamdown="table-cell"
    />
  ),
  img: MarkdownImage,
};

const documentComponents: Components = {
  ...structuralComponents,
  h1: ({ node: _node, className, ...props }) => (
    <h1 {...props} className={classes(className ?? "", s.heading, s.h1)} />
  ),
  h2: ({ node: _node, className, ...props }) => (
    <h2 {...props} className={classes(className ?? "", s.heading, s.h2)} />
  ),
  h3: ({ node: _node, className, ...props }) => (
    <h3 {...props} className={classes(className ?? "", s.heading, s.h3)} />
  ),
  p: ({ node: _node, className, ...props }) => (
    <p {...props} className={classes(className ?? "", s.paragraph)} />
  ),
  em: ({ node: _node, className, ...props }) => (
    <em {...props} className={classes(className ?? "", s.emphasis)} />
  ),
  blockquote: ({ node: _node, className, ...props }) => (
    <blockquote {...props} className={classes(className ?? "", s.quote)} />
  ),
  ul: ({ node: _node, className, ...props }) => (
    <ul {...props} className={classes(className ?? "", s.list)} />
  ),
  ol: ({ node: _node, className, ...props }) => (
    <ol {...props} className={classes(className ?? "", s.list)} />
  ),
  li: ({ node: _node, className, ...props }) => (
    <li {...props} className={classes(className ?? "", s.item)} />
  ),
};
/**
 * A record shared or published to this reader: an image is its alt text, a
 * wikilink or Studio link its label, and only a web link stays a link, showing
 * where it goes.
 */
function ReaderLink({
  href,
  children,
}: MarkdownElementProps<"a">): ReactElement {
  if (
    typeof href !== "string" ||
    !EXTERNAL_LINK.test(href) ||
    href.startsWith(WIKI_LINK_MARKER)
  )
    return <>{children}</>;
  const address = href.replace(EXTERNAL_LINK, "");
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={classes("", s.link)}
      data-streamdown="link"
    >
      {children}
      {children !== href && (
        <span className={classes("", s.linkAddress)}> ({address})</span>
      )}
    </a>
  );
}

const readerComponents: Components = {
  ...documentComponents,
  a: ReaderLink,
  img: ({ alt }) =>
    alt ? <span className={classes("", s.imageAlt)}>{alt}</span> : <></>,
};
// Raw HTML stays inert text; only the sanitizing passes run.
const readerRehypePlugins = [
  defaultRehypePlugins["sanitize"],
  defaultRehypePlugins["harden"],
].filter((plugin) => plugin !== undefined);
const readerRemarkPlugins = [
  ...Object.values(defaultRemarkPlugins),
  wikiLinkRemarkPlugin(getStudioRouterBasePath),
];
/** Lists keep their marks inside the column the answer stands in. */
const chatLists: Components = {
  ul: ({ node: _node, className, ...props }) => (
    <ul {...props} className={classes(className ?? "", s.chatList)} />
  ),
  ol: ({ node: _node, className, ...props }) => (
    <ol {...props} className={classes(className ?? "", s.chatList)} />
  ),
};
const chatComponents: Components = { ...structuralComponents, ...chatLists };
const chatProseComponents: Components = { a: MarkdownLink, ...chatLists };
const assistComponents: Components = {
  ...structuralComponents,
  p: ({ node: _node, className, ...props }) => (
    <p {...props} className={classes(className ?? "", s.assist)} />
  ),
};

const CHAT_STRUCTURE_PATTERN =
  /(^|\n)[ \t]{0,3}(?:`{3,}|~{3,})|!\[[^\]]*\]\(|^\s*\|.+\|\s*$|^[ \t]*\|?[ \t]*:?-+:?[ \t]*\|[ \t]*:?-+:?/m;

const LEADING_BLOCK = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/;
const YAML_KEY = /^[A-Za-z_][\w.-]*[ \t]*:/;

/**
 * A body can begin with a frontmatter block kept as written (keys its type
 * does not name). Markdown would read it as a rule and a setext heading, so
 * the document preview shows it as a literal YAML code block instead. Only a
 * block at the very start whose first line is a YAML key qualifies; stored
 * text and the source view are unchanged.
 */
export function fenceLeadingFrontmatter(markdown: string): string {
  const match = LEADING_BLOCK.exec(markdown);
  const inner = match?.[1];
  if (!match || inner === undefined || !YAML_KEY.test(inner)) return markdown;
  const longestRun = Math.max(
    2,
    ...(inner.match(/`+/g) ?? []).map((run) => run.length),
  );
  const fence = "`".repeat(longestRun + 1);
  return `${fence}yaml\n${inner}\n${fence}${match[2] ?? ""}${markdown.slice(match[0].length)}`;
}

const LEADING_HEADING =
  /^[ \t]*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)*/;

/**
 * The heading above a document already names it, so a body that opens with
 * that same title as a first-level heading previews without it. Any other
 * heading, or one further down, stays.
 */
export function withoutRepeatedTitle(
  markdown: string,
  title: string | undefined,
): string {
  const wanted = title?.trim();
  if (!wanted) return markdown;
  const block = LEADING_BLOCK.exec(markdown);
  const header = block && YAML_KEY.test(block[1] ?? "") ? block[0] : "";
  const rest = markdown.slice(header.length);
  const heading = LEADING_HEADING.exec(rest);
  if (!heading || !repeatsTitle(heading[1], wanted)) return markdown;
  return header + rest.slice(heading[0].length);
}

/** Native prose slots and Studio-owned controls for complete markdown. */
export function StudioMarkdown(props: {
  children: string;
  className?: string | undefined;
  presentation?: "document" | "reader" | "assist" | "chat";
  sources?: readonly CitedSource[];
  /** A document's own title, which its preview need not repeat. */
  documentTitle?: string | undefined;
}): ReactElement {
  const reader = props.presentation === "reader";
  const components = reader
    ? readerComponents
    : props.presentation === "document"
      ? documentComponents
      : props.presentation === "chat"
        ? CHAT_STRUCTURE_PATTERN.test(props.children)
          ? chatComponents
          : chatProseComponents
        : assistComponents;
  return (
    <Streamdown
      {...(props.className ? { className: props.className } : {})}
      components={components}
      controls={false}
      linkSafety={{ enabled: false }}
      {...(reader && { rehypePlugins: readerRehypePlugins })}
      remarkPlugins={
        reader
          ? readerRemarkPlugins
          : props.presentation === "chat" && props.sources?.length
            ? [
                ...previewRemarkPlugins,
                [
                  chatSourceLinks,
                  citationTargets(props.sources, getStudioRouterBasePath()),
                ],
              ]
            : previewRemarkPlugins
      }
    >
      {reader || props.presentation === "document"
        ? fenceLeadingFrontmatter(
            withoutRepeatedTitle(props.children, props.documentTitle),
          )
        : props.children}
    </Streamdown>
  );
}

/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { RuntimeStudioOperatorPanelBlock } from "@brains/sdk/internal/service-runtime";
import {
  WEBPAGE_RENDER_WIDTH,
  webpageStyles as s,
} from "./operator-webpage.styles";

type WebpageBlockData = Extract<
  RuntimeStudioOperatorPanelBlock,
  { type: "webpage" }
>;

/**
 * A web page shown as it renders: drawn at a desktop width and scaled into its
 * frame, as a picture of the page. Preserve its origin so requests for CSS,
 * fonts and images carry the preview's SameSite cookie. Never pair this with
 * allow-scripts: the page may share Studio's origin. Open its link to interact.
 */
export function WebpageBlock(props: { block: WebpageBlockData }): ReactElement {
  const viewport = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const fit = (): void =>
      setScale(element.getBoundingClientRect().width / WEBPAGE_RENDER_WIDTH);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return (): void => observer.disconnect();
  }, []);

  const { block } = props;
  return (
    <figure {...stylex.props(s.frame)} data-operator-webpage="">
      {(block.caption ?? block.tag) && (
        <figcaption {...stylex.props(s.bar)}>
          {block.caption && (
            <span {...stylex.props(s.caption)}>{block.caption}</span>
          )}
          {block.tag && <span {...stylex.props(s.tag)}>{block.tag}</span>}
        </figcaption>
      )}
      <div ref={viewport} {...stylex.props(s.viewport)}>
        <iframe
          {...stylex.props(s.page)}
          style={{ transform: `scale(${scale})` }}
          src={block.url}
          title={block.title}
          sandbox="allow-same-origin"
          referrerPolicy="no-referrer"
          loading="lazy"
          tabIndex={-1}
        />
      </div>
    </figure>
  );
}

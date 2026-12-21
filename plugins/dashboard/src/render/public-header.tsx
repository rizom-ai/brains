/** @jsxImportSource react */
import { RIZOM_GLYPHS, type RizomGlyph } from "@brains/brand-rizom";
import type { JSX } from "react";
import type { Collection } from "./explorer-data";
import { AskPanel } from "./ask-panel";

export function Glyph({ name }: { name: RizomGlyph }): JSX.Element {
  const [ink, signal] = RIZOM_GLYPHS[name];
  return (
    <svg
      className="brain-glyph"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
    >
      <path d={ink} />
      <path d={signal} />
    </svg>
  );
}

export function PublicHeader(props: {
  title: string;
  homeHref: string;
  askHref?: string | undefined;
  embeddedAsk: boolean;
  loginHref: string;
  collections: Collection[];
}): JSX.Element {
  return (
    <header className="public-header brain-bar">
      <a
        className="brain-home"
        href={props.homeHref}
        aria-label={`${props.title} · Public brain home`}
      >
        <span>{props.title}</span>
      </a>
      {props.askHref && (
        <a className="public-header-ask brain-invite" href={props.askHref}>
          <Glyph name="answer" /> Ask
        </a>
      )}
      {props.embeddedAsk && <AskPanel title={props.title} />}
      <details className="brain-menu">
        <summary aria-label="Menu">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            aria-hidden="true"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M2 8h20M2 16h20" />
          </svg>
        </summary>
        <nav className="brain-index" aria-label="Public actions">
          <a href="#overview">Overview</a>
          <a href="#knowledge">Knowledge</a>
          <a href="#network">Network</a>
          {props.collections.map(
            ({ id, label }) =>
              id !== "topics" &&
              id !== "peers" && (
                <a key={id} href={`#${id}`}>
                  {id === "works" ? "Published work" : label}
                </a>
              ),
          )}
          <a href="#connect">About &amp; connect</a>
          <button
            type="button"
            id="climateToggle"
            className="public-header-climate brain-mode"
            aria-label="Toggle climate"
          >
            ◐
          </button>
          <a
            className="public-header-sign-in brain-login"
            href={props.loginHref}
          >
            Sign in
          </a>
        </nav>
      </details>
    </header>
  );
}

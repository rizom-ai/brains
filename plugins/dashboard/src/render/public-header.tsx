/** @jsxImportSource react */
import {
  RIZOM_BRAND_ASSETS,
  RIZOM_GLYPHS,
  type RizomGlyph,
} from "@brains/brand-rizom";
import type { JSX } from "react";
import type { Collection } from "./explorer-data";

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
  homeHref: string;
  askHref?: string | undefined;
  loginHref: string;
  collections: Collection[];
}): JSX.Element {
  return (
    <header className="public-header brain-bar">
      <a
        className="brain-home"
        href={props.homeHref}
        aria-label="Rizom · Public brain home"
      >
        <img
          className="brain-day"
          alt=""
          src={`data:image/svg+xml,${encodeURIComponent(RIZOM_BRAND_ASSETS.wordmark)}`}
        />
        <img
          className="brain-night"
          alt=""
          src={`data:image/svg+xml,${encodeURIComponent(RIZOM_BRAND_ASSETS.wordmarkInverse)}`}
        />
      </a>
      <a className="brain-tab" href="#overview">
        Canopy
      </a>
      {props.collections.length > 0 && (
        <a className="brain-tab" data-threads-link="" href="#threads" hidden>
          Threads
        </a>
      )}
      <details className="brain-menu">
        <summary>Index</summary>
      </details>
      <nav aria-label="Public actions">
        <a href="#knowledge">Knowledge</a>
        <a href="#network">Network</a>
        <a href="#connect">Connect</a>
        {props.askHref && (
          <a className="public-header-ask brain-ask-link" href={props.askHref}>
            Ask ↗
          </a>
        )}
        <a className="public-header-sign-in brain-login" href={props.loginHref}>
          Sign in
        </a>
      </nav>
      <button
        type="button"
        id="climateToggle"
        className="public-header-climate brain-mode"
        aria-label="Toggle climate"
      >
        ◐
      </button>
    </header>
  );
}

/** @jsxImportSource react */
import type { JSX } from "react";
import { sourceHref } from "./reading-paths";
import type { DashboardRenderInput } from "./types";

export function Colophon({
  appInfo,
}: Pick<DashboardRenderInput, "appInfo">): JSX.Element {
  // The request origin may serve only this dashboard, not a public website.
  const site = appInfo.interactions.find(
    (door) =>
      door.pluginId === "webserver" &&
      door.id === "site" &&
      door.visibility === "public" &&
      door.status === "available",
  );
  const href = sourceHref(site?.href);
  return (
    <footer className="brain-footer">
      <nav aria-label="Footer">
        {href && (
          <a
            className="brain-site"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>{new URL(href).host}</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M3 13 13 3M4 3h9v9" />
            </svg>
          </a>
        )}
        <a href="#connect">About &amp; connect</a>
        <a href="#overview">Overview</a>
        <button
          type="button"
          className="brain-top"
          aria-label="Back to top"
          hidden
        >
          <span>Back to top</span>
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M10 18V3M3 10l7-7 7 7" />
          </svg>
        </button>
      </nav>
    </footer>
  );
}

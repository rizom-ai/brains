import { RIZOM_BRAND_ASSETS } from "@brains/brand-rizom";
import { RIZOM_CLIMATE_BACKGROUNDS } from "@brains/brand-rizom/colors";
import { RIZOM_CONSOLE_CSS } from "@brains/brand-rizom/console";
import { CONSOLE_CLIMATE_SCRIPT } from "@brains/console-theme";
import { escapeHtml } from "@brains/utils/string-utils";

/** One auth page: its words are text, its body and script the page's own markup. */
export interface AuthPage {
  /** The browser tab's title. */
  title: string;
  /** The short label over the heading: which step this is. */
  label: string;
  heading: string;
  /** Markup under the heading. */
  body: string;
  /** Script for the page's controls; it may use {@link PAGE_SCRIPT}'s helpers. */
  script?: string;
  /** Who meets this brain, named beside the drawing's first form. */
  joint?: string;
}

const FAVICON = `data:image/svg+xml,${encodeURIComponent(RIZOM_BRAND_ASSETS.favicon)}`;

/**
 * The page the way Studio is drawn: the brand's tokens and embedded faces,
 * so nothing is asked of another site. The status colors come with the
 * shared theme base the brand sheet starts with.
 */
const PAGE_CSS = `${RIZOM_CONSOLE_CSS}
*, *::before, *::after { box-sizing: border-box; }
html { height: 100%; }
body {
  margin: 0;
  min-height: 100dvh;
  display: grid;
  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-body);
  font-size: 1.0625rem;
  line-height: var(--rizom-body-leading);
  -webkit-font-smoothing: antialiased;
}
::selection { background: var(--color-selection-bg); color: var(--color-selection-text); }
.sheet {
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 2.5rem;
  min-width: 0;
  padding: clamp(1.25rem, 4vw, 2.5rem) clamp(1.25rem, 6vw, 4.5rem) clamp(2rem, 6vw, 4rem);
}
.chrome { display: flex; align-items: center; gap: 0.75rem; min-height: 2rem; }
.mark { pointer-events: none; }
.mark svg { display: block; width: 2rem; height: 2rem; }
.mark-dark, [data-theme="dark"] .mark-light { display: none; }
[data-theme="dark"] .mark-dark { display: block; }
.host {
  font-family: var(--font-label);
  font-size: var(--text-label-md);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}
.argument { align-self: center; width: 100%; max-width: 31rem; padding-bottom: 4vh; }
.label {
  margin: 0 0 1rem;
  font-family: var(--font-label);
  font-size: var(--text-label-sm);
  font-weight: 500;
  letter-spacing: var(--rizom-label-tracking);
  text-transform: uppercase;
  color: var(--color-accent-text);
}
h1 {
  margin: 0;
  font-family: var(--font-display);
  font-weight: var(--rizom-display-weight);
  font-size: clamp(2.25rem, 1.6rem + 2.6vw, 3.25rem);
  line-height: 1.02;
  letter-spacing: -0.023em;
  text-wrap: balance;
  overflow-wrap: break-word;
}
p { margin: 1.1rem 0 0; }
.lede { font-size: var(--text-body-md); }
.note { color: var(--color-text-muted); font-size: var(--text-body-sm); }
.actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.75rem; }
.actions form { display: contents; }
button, .button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  padding: 0 1.4rem;
  border: 1px solid var(--color-accent);
  border-radius: var(--rizom-radius-control);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font: 600 1rem/1.2 var(--font-body);
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color var(--rizom-motion-duration) var(--rizom-motion-easing),
    border-color var(--rizom-motion-duration) var(--rizom-motion-easing);
}
button:hover, .button:hover { background: var(--color-brand-hover); border-color: var(--color-brand-hover); }
button:focus-visible, .button:focus-visible, input:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}
button:disabled { cursor: progress; opacity: 0.6; }
button.quiet, .button.quiet { background: transparent; border-color: var(--color-rule-strong); color: var(--color-text); }
button.quiet:hover, .button.quiet:hover { background: var(--color-bg-muted); border-color: var(--color-text); }
[role="status"] {
  min-height: 1.5em;
  margin-top: 0.9rem;
  font-size: var(--text-body-sm);
  color: var(--color-text-muted);
}
[role="status"][data-tone="error"] { color: var(--color-error); font-weight: 600; }
.other { margin-top: 1.5rem; padding-top: 1.5rem; border-top: 1px solid var(--color-border); }
.other > p:first-child { margin-top: 0; }
.other label { display: block; margin-top: 1rem; font-size: var(--text-body-xs); font-weight: 600; }
.field { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.4rem; }
.field button { flex: 1 0 auto; }
.field input {
  flex: 3 1 12rem;
  min-width: 0;
  min-height: 3rem;
  padding: 0 0.85rem;
  border: 1px solid var(--color-rule-strong);
  border-radius: var(--rizom-radius-control);
  background: var(--color-bg-card);
  color: var(--color-text);
  font: 400 1rem var(--font-body);
}
.field input::placeholder { color: var(--color-text-light); }
.help {
  margin-top: 2rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: var(--text-body-xs);
}
code {
  padding: 0.1rem 0.35rem;
  border-radius: var(--rizom-radius-control);
  background: var(--color-bg-muted);
  font-family: var(--font-label);
  font-size: 0.875em;
  overflow-wrap: anywhere;
}
.scopes { margin: 1.25rem 0 0; padding: 0; list-style: none; border-bottom: 1px solid var(--color-border); }
.scopes li { padding: 0.8rem 0; border-top: 1px solid var(--color-border); }
.scopes b { display: block; font-weight: 600; }
.scopes span { display: block; color: var(--color-text-muted); font-size: var(--text-body-sm); }
.artwork { display: none; }
@media (min-width: 56rem) {
  body { grid-template-columns: minmax(0, 1fr) minmax(0, 0.82fr); }
  .artwork {
    display: grid;
    place-items: center;
    padding: 3rem;
    overflow: hidden;
    background: var(--palette-rizom-carbon);
    pointer-events: none;
  }
  [data-theme="dark"] .artwork { background: var(--palette-rizom-night-deep); }
}
.joint { position: relative; width: min(28rem, 64%); }
.joint svg { display: block; width: 100%; height: auto; }
.joint-label {
  position: absolute;
  max-width: 82%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-label);
  font-size: var(--text-label-sm);
  color: var(--palette-rizom-chalk-muted);
}
.joint-from { left: 9%; bottom: 95%; letter-spacing: var(--rizom-label-tracking); text-transform: uppercase; }
.joint-to { right: 9%; top: 95%; }
@media (prefers-reduced-motion: no-preference) {
  .joint path { stroke-dasharray: 122; animation: joint-draw 0.9s var(--rizom-motion-easing) both; }
  .joint path:last-of-type { animation-delay: 0.18s; }
  .joint-label { animation: joint-name 0.4s 0.9s both; }
  [data-state="waiting"] .joint path:last-of-type { animation: joint-wait 1.1s ease-in-out infinite alternate; }
}
@keyframes joint-draw { from { stroke-dashoffset: 122; } to { stroke-dashoffset: 0; } }
@keyframes joint-name { from { opacity: 0; } to { opacity: 1; } }
@keyframes joint-wait { from { opacity: 1; } to { opacity: 0.35; } }`;

/**
 * What every page's script starts with: the address this page was opened at,
 * written where the page names the brain, and one way to run a control's
 * work: the control waits, the status says so, a failure is said in words.
 */
const PAGE_SCRIPT = `
    document.querySelectorAll('[data-host]').forEach((element) => { element.textContent = location.host; });
    function say(status, text, tone) {
      status.textContent = text;
      if (tone) status.dataset.tone = tone;
      else delete status.dataset.tone;
    }
    function explain(error) {
      if (error && error.name === 'NotAllowedError') return 'No passkey was used. Try again when you are ready.';
      return error instanceof Error ? error.message : String(error);
    }
    async function attempt(control, status, waiting, work) {
      control.disabled = true;
      document.documentElement.dataset.state = 'waiting';
      say(status, waiting);
      try {
        await work();
      } catch (error) {
        say(status, explain(error), 'error');
        control.disabled = false;
        delete document.documentElement.dataset.state;
      }
    }`;

/**
 * An auth page's whole document. It takes the climate chosen in Studio, and
 * the system's until one is chosen. The drawing beside the argument is the
 * open joint: who is signing in, and this brain.
 */
export function renderAuthPage(page: AuthPage, nonce: string): string {
  const joint = page.joint
    ? {
        from: `<span class="joint-label joint-from">${escapeHtml(page.joint)}</span>`,
        to: `<span class="joint-label joint-to" data-host></span>`,
      }
    : { from: "", to: "" };
  return `<!doctype html>
<html lang="en" data-climate="paper" data-theme="light" data-climate-follow-system>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(page.title)}</title>
    <link rel="icon" type="image/svg+xml" href="${escapeHtml(FAVICON)}" />
    <meta name="theme-color" media="(prefers-color-scheme: light)" content="${RIZOM_CLIMATE_BACKGROUNDS.paper}" />
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="${RIZOM_CLIMATE_BACKGROUNDS.instrument}" />
    <script nonce="${nonce}">${CONSOLE_CLIMATE_SCRIPT}</script>
    <style nonce="${nonce}">${PAGE_CSS}</style>
  </head>
  <body>
    <main class="sheet">
      <div class="chrome">
        <span class="mark mark-light">${RIZOM_BRAND_ASSETS.mark}</span>
        <span class="mark mark-dark">${RIZOM_BRAND_ASSETS.markInverse}</span>
        <span class="host" data-host></span>
      </div>
      <div class="argument">
        <p class="label">${escapeHtml(page.label)}</p>
        <h1>${escapeHtml(page.heading)}</h1>
        ${page.body}
      </div>
    </main>
    <div class="artwork" aria-hidden="true">
      <div class="joint">
        ${joint.from}
        ${RIZOM_BRAND_ASSETS.markInverse}
        ${joint.to}
      </div>
    </div>
    <script nonce="${nonce}">${PAGE_SCRIPT}
    ${page.script ?? ""}</script>
  </body>
</html>`;
}

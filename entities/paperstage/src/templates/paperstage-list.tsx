import type { JSX } from "react";
import { formatDate } from "@rizom/brain-ui";
import { z } from "@brains/sdk/entities";
import {
  PAPERSTAGE_POSTER_CSS,
  PHONE_QUERY,
  PaperstagePoster,
} from "@brains/paperstage-format";

// Each item as the data source lists it, with the link fields the site
// builder adds to every entity it renders.
const itemSchema = z.object({
  id: z.string(),
  created: z.string(),
  url: z.string().optional(),
  metadata: z.object({
    title: z.string(),
    description: z.string().nullable(),
    publishedAt: z.string().nullable(),
    event: z.string().nullable(),
    stage: z.string().nullable().optional(),
  }),
});
const listPropsSchema = z.object({ paperstage: z.array(itemSchema) });

// Each card shows the paperstage's poster: its opening, drawn light. On a
// wide screen with a pointer, its own page plays over the poster while the
// card is in view or a screen from it, at a screen's size drawn at this
// scale, and is let go after. A phone never gets a page: a live stage at a screen's size, even two
// at once, closed the tab on an iPhone. The page carries no frame; the script
// makes one only where it may play, so without a script none loads either.
const SCREEN = { width: 1280, height: 800 };
const SCALE = 0.3;
const CARD_WIDTH = SCREEN.width * SCALE;

const GALLERY_SCRIPT = `(() => {
  const phone = window.matchMedia?.(${JSON.stringify(PHONE_QUERY)}).matches ?? true;
  if (phone || !("IntersectionObserver" in window)) return;
  const show = (preview, near) => {
    let frame = preview.querySelector("iframe");
    if (!frame) {
      if (!near) return;
      frame = document.createElement("iframe");
      frame.title = preview.dataset.title ?? "";
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      preview.append(frame);
    }
    const want = near ? preview.dataset.src : "about:blank";
    if (frame.getAttribute("src") !== want) frame.setAttribute("src", want);
  };
  const watch = new IntersectionObserver((entries) => {
    entries.forEach((entry) => show(entry.target, entry.isIntersecting));
  }, { rootMargin: "100% 0px" });
  document.querySelectorAll(".ps-gallery__preview[data-src]").forEach((preview) => watch.observe(preview));
})();`;

const GALLERY_CSS = `${PAPERSTAGE_POSTER_CSS}
.ps-gallery { box-sizing: border-box; width: 100%; max-width: 1240px; margin: 0 auto; padding: 4rem 1.5rem; color: var(--color-text, inherit); }
.ps-gallery h1 { color: var(--color-heading, var(--color-text, inherit)); }
.ps-gallery__heading { margin: 0 0 2.5rem; font-family: var(--font-heading, inherit); font-size: clamp(2rem, 4vw, 3rem); line-height: 1.1; text-align: center; }
.ps-gallery__grid { display: grid; gap: 2.5rem 2rem; justify-content: center;
  grid-template-columns: repeat(auto-fill, ${CARD_WIDTH}px); }
.ps-gallery__card { display: block; box-sizing: border-box; width: ${CARD_WIDTH + 2}px; border: 1px solid color-mix(in srgb, var(--color-text, #18132a) 14%, transparent);
  border-radius: 14px; overflow: hidden; background: var(--color-bg-subtle, var(--color-bg, #fff)); color: inherit; text-decoration: none;
  transition: border-color 160ms ease, box-shadow 160ms ease; }
.ps-gallery__preview { position: relative; overflow: hidden; width: ${CARD_WIDTH}px; height: ${SCREEN.height * SCALE}px;
  background: var(--color-bg-muted, #ebe2cb); }
.ps-gallery__preview iframe { position: absolute; inset: 0 auto auto 0; border: 0;
  width: ${SCREEN.width}px; height: ${SCREEN.height}px;
  transform: scale(${SCALE}); transform-origin: 0 0; pointer-events: none; }
a.ps-gallery__card:hover, a.ps-gallery__card:focus-visible { border-color: var(--color-accent, #b8410c);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent, #b8410c) 16%, transparent); outline: none; }
.ps-gallery__cap { padding: 0.7rem 0.9rem 0.85rem; font-family: var(--font-sans, system-ui, sans-serif); }
.ps-gallery__title { margin: 0 0 0.2rem; font-family: var(--font-sans, system-ui, sans-serif); font-size: 1rem; font-weight: 600; line-height: 1.3;
  color: var(--color-text, inherit); }
.ps-gallery__description { margin: 0; font-size: 0.9rem; line-height: 1.45; color: var(--color-text-muted, inherit); }
.ps-gallery__meta { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--color-text-muted, inherit); opacity: 0.8; }
@media (max-width: ${CARD_WIDTH + 48}px) {
  .ps-gallery__grid { grid-template-columns: 1fr; }
  .ps-gallery__card { width: 100%; }
  .ps-gallery__preview { width: 100%; }
}
`;

type Item = z.output<typeof itemSchema>;

/** Its occasion and date, the date once: left out when the occasion names it. */
function occasion(item: Item): string {
  const date = formatDate(item.metadata.publishedAt ?? item.created, {
    style: "long",
  });
  const event = item.metadata.event;
  if (!event) return date;
  return event.includes(date) ? event : `${event} · ${date}`;
}

function Preview({ item }: { item: Item }): JSX.Element {
  return (
    <div
      className="ps-gallery__preview"
      {...(item.url !== undefined && {
        "data-src": item.url,
        "data-title": `${item.metadata.title}, opening screen`,
      })}
    >
      <PaperstagePoster
        title={item.metadata.title}
        stage={item.metadata.stage}
      />
    </div>
  );
}

/**
 * The gallery of paperstages: each one's opening as a poster, played live on a
 * wide screen while in view, as a card that opens it, with its title, line, occasion and date.
 */
export function PaperstageList(props: unknown): JSX.Element {
  const parsed = listPropsSchema.safeParse(props);
  const items = parsed.success ? parsed.data.paperstage : [];
  return (
    <div className="ps-gallery">
      <style dangerouslySetInnerHTML={{ __html: GALLERY_CSS }} />
      <h1 className="ps-gallery__heading">Gallery</h1>
      {items.length === 0 ? (
        <p>No paperstages yet.</p>
      ) : (
        <div className="ps-gallery__grid">
          {items.map((item) => {
            const meta = occasion(item);
            const body = (
              <>
                <Preview item={item} />
                <div className="ps-gallery__cap">
                  <h2 className="ps-gallery__title">{item.metadata.title}</h2>
                  {item.metadata.description !== null && (
                    <p className="ps-gallery__description">
                      {item.metadata.description}
                    </p>
                  )}
                  <p className="ps-gallery__meta">{meta}</p>
                </div>
              </>
            );
            return item.url !== undefined ? (
              <a key={item.id} className="ps-gallery__card" href={item.url}>
                {body}
              </a>
            ) : (
              <div key={item.id} className="ps-gallery__card">
                {body}
              </div>
            );
          })}
        </div>
      )}
      {items.some((item) => item.url !== undefined) && (
        <script dangerouslySetInnerHTML={{ __html: GALLERY_SCRIPT }} />
      )}
    </div>
  );
}

import type { JSX } from "react";
import { formatDate } from "@rizom/brain-ui";
import { z } from "@brains/sdk/entities";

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
  }),
});
const listPropsSchema = z.object({ paperstage: z.array(itemSchema) });

// A preview is the paperstage's own page at a screen's size, drawn at this
// scale: what plays on its opening screen is what the card shows. A page is
// loaded only while its card is near the view and let go after: a phone holds
// only so many live pages, and six at once closed the tab on an iPhone.
const SCREEN = { width: 1280, height: 800 };
const SCALE = 0.3;
const CARD_WIDTH = SCREEN.width * SCALE;

const GALLERY_SCRIPT = `(() => {
  const frames = document.querySelectorAll(".ps-gallery__preview iframe[data-src]");
  const show = (frame, near) => {
    const want = near ? frame.dataset.src : "about:blank";
    if (frame.getAttribute("src") !== want) frame.setAttribute("src", want);
  };
  if (!("IntersectionObserver" in window)) { frames.forEach((frame) => show(frame, true)); return; }
  const watch = new IntersectionObserver((entries) => {
    entries.forEach((entry) => show(entry.target, entry.isIntersecting));
  }, { rootMargin: "0px" });
  frames.forEach((frame) => watch.observe(frame));
})();`;

const GALLERY_CSS = `
.ps-gallery { box-sizing: border-box; width: 100%; max-width: 1240px; margin: 0 auto; padding: 4rem 1.5rem; color: var(--color-text, inherit); }
.ps-gallery h1, .ps-gallery__title { color: var(--color-heading, var(--color-text, inherit)); }
.ps-gallery__heading { margin: 0 0 2.5rem; font-family: var(--font-heading, inherit); font-size: clamp(2rem, 4vw, 3rem); line-height: 1.1; text-align: center; }
.ps-gallery__grid { display: grid; gap: 2.5rem 2rem; justify-content: center;
  grid-template-columns: repeat(auto-fill, ${CARD_WIDTH}px); }
.ps-gallery__card { display: block; width: ${CARD_WIDTH}px; color: inherit; text-decoration: none; }
.ps-gallery__preview { position: relative; overflow: hidden; border-radius: 6px;
  width: ${CARD_WIDTH}px; height: ${SCREEN.height * SCALE}px;
  background: var(--color-bg-muted, #ebe2cb); box-shadow: 0 1px 0 rgb(0 0 0 / 0.08), 0 8px 24px -12px rgb(0 0 0 / 0.35);
  transition: transform 160ms ease, box-shadow 160ms ease; }
.ps-gallery__preview iframe { position: absolute; inset: 0 auto auto 0; border: 0;
  width: ${SCREEN.width}px; height: ${SCREEN.height}px;
  transform: scale(${SCALE}); transform-origin: 0 0; pointer-events: none; }
.ps-gallery__card:hover .ps-gallery__preview, .ps-gallery__card:focus-visible .ps-gallery__preview {
  transform: translateY(-3px); box-shadow: 0 1px 0 rgb(0 0 0 / 0.08), 0 14px 30px -12px rgb(0 0 0 / 0.45); }
.ps-gallery__title { margin: 0.9rem 0 0.25rem; font-size: 1.15rem; line-height: 1.3; }
.ps-gallery__description { margin: 0; font-size: 0.95rem; line-height: 1.45; color: var(--color-text-muted, inherit); }
.ps-gallery__meta { margin: 0.35rem 0 0; font-size: 0.8rem; color: var(--color-text-muted, inherit); opacity: 0.8; }
@media (max-width: ${CARD_WIDTH + 48}px) {
  .ps-gallery__grid { grid-template-columns: 1fr; }
  .ps-gallery__card { width: 100%; }
}
`;

type Item = z.output<typeof itemSchema>;

function Preview({ item }: { item: Item }): JSX.Element {
  return (
    <div className="ps-gallery__preview">
      {item.url !== undefined && (
        <iframe
          data-src={item.url}
          title={`${item.metadata.title}, opening screen`}
          tabIndex={-1}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

/**
 * The gallery of paperstages: each one's opening screen, live while in view, as a card that
 * opens it, with its title, line, occasion and date.
 */
export function PaperstageList(props: unknown): JSX.Element {
  const parsed = listPropsSchema.safeParse(props);
  const items = parsed.success ? parsed.data.paperstage : [];
  return (
    <div className="ps-gallery">
      <style dangerouslySetInnerHTML={{ __html: GALLERY_CSS }} />
      <h1 className="ps-gallery__heading">Paperstages</h1>
      {items.length === 0 ? (
        <p>No paperstages yet.</p>
      ) : (
        <div className="ps-gallery__grid">
          {items.map((item) => {
            const meta = [
              item.metadata.event,
              formatDate(item.metadata.publishedAt ?? item.created),
            ]
              .filter(Boolean)
              .join(" · ");
            const body = (
              <>
                <Preview item={item} />
                <h2 className="ps-gallery__title">{item.metadata.title}</h2>
                {item.metadata.description !== null && (
                  <p className="ps-gallery__description">
                    {item.metadata.description}
                  </p>
                )}
                <p className="ps-gallery__meta">{meta}</p>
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

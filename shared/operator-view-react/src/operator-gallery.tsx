/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import type {
  RuntimeOperatorActionControl,
  RuntimeOperatorLaunchIntent,
  RuntimeStudioOperatorPanelBlock,
} from "@brains/sdk/internal/service-runtime";
import { OperatorLink } from "./operator-view-links";
import { OperatorMetadata } from "./operator-metadata";
import { Actions } from "./operator-view-actions";
import { galleryStyles as s } from "./operator-gallery.styles";

type ListItem = Extract<
  RuntimeStudioOperatorPanelBlock,
  { type: "list" }
>["items"][number];

/**
 * Cards in a grid, each led by its picture: what was made comes first, what
 * it is and what to do with it under it. A card's actions stay in view.
 */
export function GalleryList(props: {
  items: readonly ListItem[];
  onAction: (action: RuntimeOperatorActionControl) => Promise<unknown>;
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
}): ReactElement {
  return (
    <ul {...stylex.props(s.grid)} data-gallery="">
      {props.items.map((item) => (
        <li
          key={item.id}
          {...stylex.props(s.card)}
          data-gallery-card={item.id}
          data-row-id={item.id}
        >
          {item.picture && (
            <div {...stylex.props(s.picture)}>
              <img
                {...stylex.props(s.image)}
                src={item.picture.src}
                alt={item.picture.alt}
                loading="lazy"
                decoding="async"
              />
            </div>
          )}
          <div {...stylex.props(s.copy)}>
            <p {...stylex.props(s.title)}>
              {item.link ? (
                <OperatorLink
                  target={item.link}
                  emphasis="title"
                  onOpenEntity={props.onOpenEntity}
                  onLaunch={props.onLaunch}
                >
                  {item.title}
                </OperatorLink>
              ) : (
                item.title
              )}
            </p>
            {item.metadata && item.metadata.length > 0 && (
              <small {...stylex.props(s.meta)}>
                <OperatorMetadata values={item.metadata} />
              </small>
            )}
          </div>
          {item.actions && item.actions.length > 0 && (
            <div {...stylex.props(s.actions)}>
              <Actions
                actions={item.actions}
                onAction={props.onAction}
                label={item.title}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

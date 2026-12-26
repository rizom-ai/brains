/** @jsxImportSource react */
import {
  OperatorSegmentedGroup,
  OperatorSegmentedButton,
} from "./operator-segmented";
import {
  OperatorRecordCopy,
  OperatorRecordDescription,
} from "./operator-record";
import {
  OperatorList,
  OperatorRecordRow,
  OperatorBadge,
} from "./operator-list";
import { listStyles as list } from "./operator-list.styles";
import { OperatorSource } from "./operator-source";
import { rendererLayoutStyles as rendererLayout } from "./operator-renderer-layout.styles";
import * as stylex from "@stylexjs/stylex";
import { OperatorMetadata } from "./operator-metadata";
import type {
  RuntimeOperatorActionControl,
  RuntimeOperatorLaunchIntent,
  RuntimeStudioOperatorPanelBlock,
} from "@brains/sdk/internal/service-runtime";
import { useContext, useState, type DragEvent, type ReactElement } from "react";
import {
  OperatorRendererHostContext,
  OpenDetailContext,
  OpenItemContext,
} from "./operator-view-host";
import { OperatorLink } from "./operator-view-links";
import { Actions } from "./operator-view-actions";
import { LogList } from "./operator-log";
import { ChipList, RankedList } from "./operator-ranked";
import { GalleryList } from "./operator-gallery";

export type RuntimeListItem = Extract<
  RuntimeStudioOperatorPanelBlock,
  { type: "list" }
>["items"][number];

export function ListItems(props: {
  items: readonly RuntimeListItem[];
  /** Ranked, chip and gallery lists draw their own rows. */
  presentation?: Exclude<
    Extract<RuntimeStudioOperatorPanelBlock, { type: "list" }>["presentation"],
    "ranked" | "chips" | "gallery"
  >;
  onAction: (action: RuntimeOperatorActionControl) => Promise<unknown>;
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
  openId?: string | undefined;
  /**
   * Cards of a matrix: badges and further links read under the copy, and the
   * card's own link and its moves share the foot.
   */
  card?: boolean | undefined;
  /** Cards with drop actions can be dragged; the matrix answers the drop. */
  drag?:
    { start: (item: RuntimeListItem) => void; end: () => void } | undefined;
}): ReactElement {
  const { components } = useContext(OperatorRendererHostContext);
  const drag = props.drag;
  const { Disclosure } = components;
  const master = useContext(OpenDetailContext) !== null;
  return (
    <OperatorList
      density={components.density}
      presentation={props.presentation}
    >
      {props.items.map((item, index) => {
        const metadata = item.metadata ?? [];
        const card = props.card === true;
        const badgesInCopy = item.badgePlacement === "copy";
        const links = item.links ?? [];
        const compactCard = card && components.compactMatrix === true;
        const narrow = !card && components.compactRows === true;
        const splitLinks = card && !compactCard;
        const footLinks = splitLinks ? links.slice(0, 1) : links;
        const copyLinks = splitLinks ? links.slice(1) : [];
        const linkNav = (
          shown: typeof links,
          label: string,
          quiet = false,
        ): ReactElement | null =>
          shown.length > 0 ? (
            <nav
              {...stylex.props(list.links, compactCard && list.cardLinks)}
              aria-label={label}
            >
              {shown.map((link, linkIndex) => (
                <OperatorLink
                  key={`${link.label}:${linkIndex}`}
                  target={link.target}
                  emphasis={
                    // Attention links are what to do next, offered as buttons.
                    props.presentation === "attention"
                      ? "action"
                      : quiet
                        ? "quiet"
                        : "normal"
                  }
                  onOpenEntity={props.onOpenEntity}
                  onLaunch={props.onLaunch}
                >
                  {link.label}
                </OperatorLink>
              ))}
            </nav>
          ) : null;
        const badges = item.badges?.map((badge, badgeIndex) => (
          <OperatorBadge
            key={`${badge.label}:${badgeIndex}`}
            density={components.density}
            tone={badge.tone}
          >
            {badge.label}
          </OperatorBadge>
        ));
        return (
          <OperatorRecordRow
            key={item.id}
            rowId={item.id}
            density={components.density}
            tone={item.tone}
            selected={props.openId === item.id}
            master={master && props.openId !== undefined}
            card={card}
            compactCard={compactCard}
            narrow={narrow}
            stacked={
              card ||
              props.presentation === "activity" ||
              props.presentation === "attention"
            }
            railed={
              props.presentation === "attention" &&
              (item.tone === "warn" || item.tone === "error")
            }
            interactive={Boolean(item.link ?? item.links?.length)}
            drag={
              drag && dropActions(item).length > 0
                ? {
                    onStart: (event: DragEvent): void => {
                      // Firefox starts a drag only once it carries data.
                      event.dataTransfer.setData("text/plain", item.id);
                      drag.start(item);
                    },
                    onEnd: drag.end,
                  }
                : undefined
            }
            trailing={
              item.count !== undefined ||
              (!card && !badgesInCopy && Boolean(item.badges?.length)) ||
              Boolean(item.actions?.length) ||
              footLinks.length > 0 ? (
                // The row’s facts, then its moves, then where to go.
                <>
                  {item.count !== undefined && (
                    <span {...stylex.props(list.count)}>{item.count}</span>
                  )}
                  {!card && !badgesInCopy && badges}
                  {/* Lead actions are the row's next move: buttons, not links. */}
                  <Actions
                    actions={(item.actions ?? []).slice(0, lead(item))}
                    onAction={props.onAction}
                    label={item.title}
                  />
                  <Actions
                    actions={(item.actions ?? []).slice(lead(item))}
                    onAction={props.onAction}
                    subordinate
                    {...(lead(item) > 0 ? { menu: true } : {})}
                    label={item.title}
                    triggerLabel={item.actionsLabel}
                  />
                  {/* Beside the moves, where to go recedes. */}
                  {linkNav(
                    footLinks,
                    `${item.title} links`,
                    Boolean(item.actions?.length),
                  )}
                </>
              ) : undefined
            }
          >
            <OperatorRecordCopy
              density={components.density}
              lead={
                props.presentation === "attention" && metadata.length > 0 ? (
                  <small {...stylex.props(list.footerMetadata)}>
                    <OperatorMetadata values={metadata} />
                  </small>
                ) : undefined
              }
              metadata={props.presentation === "attention" ? [] : metadata}
              presentation={props.presentation}
              narrow={narrow}
              primary={index === 0}
              clamp={master}
              title={
                item.link ? (
                  <OperatorLink
                    target={item.link}
                    emphasis="title"
                    stretch={components.stretchRows ? true : undefined}
                    onOpenEntity={props.onOpenEntity}
                    onLaunch={props.onLaunch}
                  >
                    {item.title}
                  </OperatorLink>
                ) : (
                  item.title
                )
              }
              description={
                item.description &&
                props.presentation !== "editorial" &&
                (item.tone === "warn" || item.tone === "error") &&
                item.description.length > 160 ? (
                  <div {...stylex.props(list.controls)}>
                    <OperatorRecordDescription
                      text={item.description}
                      density={components.density}
                      clamp
                    />
                    <Disclosure
                      title={item.title}
                      triggerLabel="Details"
                      className="operator-issue-details"
                    >
                      <OperatorSource
                        text={item.description}
                        density={components.density}
                        framed={false}
                      />
                    </Disclosure>
                  </div>
                ) : (
                  item.description
                )
              }
            >
              {(card || badgesInCopy) && badges && badges.length > 0 && (
                <span {...stylex.props(list.tags)}>{badges}</span>
              )}
              {linkNav(copyLinks, `${item.title} sources`)}
              {item.tags && item.tags.length > 0 && (
                <span {...stylex.props(list.tags)}>
                  {item.tags.map((tag) => (
                    <OperatorBadge key={tag} density={components.density}>
                      {tag}
                    </OperatorBadge>
                  ))}
                </span>
              )}
            </OperatorRecordCopy>
          </OperatorRecordRow>
        );
      })}
    </OperatorList>
  );
}

export function ListBlock(props: {
  block: Extract<RuntimeStudioOperatorPanelBlock, { type: "list" }>;
  onAction: (action: RuntimeOperatorActionControl) => Promise<unknown>;
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
}): ReactElement {
  const [activeFilter, setActiveFilter] = useState(
    props.block.filter?.defaultValue ?? "all",
  );
  const openItem = useContext(OpenItemContext);
  const allValue = props.block.filter?.allValue ?? "all";
  const items = props.block.items.filter(
    (item) =>
      !props.block.filter ||
      activeFilter === allValue ||
      item.filterValues?.includes(activeFilter),
  );
  if (props.block.items.length === 0) {
    return <p {...stylex.props(rendererLayout.empty)}>{props.block.empty}</p>;
  }
  return (
    <div>
      {props.block.filter && (
        <OperatorSegmentedGroup
          data-filter=""
          role="group"
          aria-label={props.block.filter.label}
        >
          {props.block.filter.options.map((option) => (
            <OperatorSegmentedButton
              key={option.value}
              type="button"
              emphasis={option.emphasis === "gap" ? "attention" : undefined}
              aria-pressed={activeFilter === option.value}
              data-emphasis={option.emphasis}
              onClick={() => setActiveFilter(option.value)}
            >
              {option.label}
              {option.count !== undefined ? ` (${option.count})` : ""}
            </OperatorSegmentedButton>
          ))}
        </OperatorSegmentedGroup>
      )}
      {items.length === 0 ? (
        <p {...stylex.props(rendererLayout.empty)}>{props.block.empty}</p>
      ) : props.block.presentation === "ranked" ? (
        <RankedList
          items={items}
          unit={props.block.unit}
          onOpenEntity={props.onOpenEntity}
          onLaunch={props.onLaunch}
        />
      ) : props.block.presentation === "chips" ? (
        <ChipList
          items={items}
          unit={props.block.unit}
          onOpenEntity={props.onOpenEntity}
          onLaunch={props.onLaunch}
        />
      ) : props.block.presentation === "gallery" ? (
        <GalleryList
          items={items}
          onAction={props.onAction}
          onOpenEntity={props.onOpenEntity}
          onLaunch={props.onLaunch}
        />
      ) : props.block.presentation === "log" ? (
        <LogList
          items={items}
          onOpenEntity={props.onOpenEntity}
          onLaunch={props.onLaunch}
        />
      ) : (
        <ListItems
          items={items}
          presentation={props.block.presentation}
          onAction={props.onAction}
          onOpenEntity={props.onOpenEntity}
          onLaunch={props.onLaunch}
          openId={openItem}
        />
      )}
    </div>
  );
}

/** How many of the row's actions show as buttons before its menu. */
function lead(item: { readonly leadActions?: number | undefined }): number {
  return item.leadActions ?? 0;
}

/** The card's actions that run when it is dropped on another cell. */
export function dropActions(
  item: RuntimeListItem,
): readonly RuntimeOperatorActionControl[] {
  return (item.actions ?? []).filter(
    (action) => action.dropTarget !== undefined && action.disabled !== true,
  );
}

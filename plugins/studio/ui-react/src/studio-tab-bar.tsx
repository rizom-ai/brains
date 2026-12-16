/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { useId, useRef, useState, type ReactElement } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@brains/app-ui-react";
import { isPlainLinkClick } from "./link-click";
import { usePickerBack } from "./studio-picker-back";
import type { PhoneTab, PhoneTabOption } from "./phone-tabs";
import type { StudioArea } from "./studio-areas";
import { StudioAreaMark } from "./studio-desktop-navigation";
import { tabBarStyles as s } from "./studio-tab-bar.styles";

function attentionLabel(count: number): string {
  return `${count} ${count === 1 ? "needs" : "need"} you`;
}

/**
 * Single destinations are links; sections with several destinations are
 * buttons that open a picker on the first tap, without leaving the page.
 */
export function StudioTabBar(props: {
  tabs: readonly PhoneTab[];
  activeValue: string;
  onSelect: (value: string) => void;
}): ReactElement {
  const [sheetArea, setSheetArea] = useState<StudioArea | null>(null);
  const [lastValue, setLastValue] = useState(props.activeValue);
  const returnFocus = useRef<HTMLElement | null>(null);
  const sheetContent = useRef<HTMLDivElement | null>(null);
  const sheetId = useId();

  // Back/Forward also dismisses a picker. Store only its area so refreshed
  // counts and admitted destinations remain live while it is open.
  if (lastValue !== props.activeValue) {
    setLastValue(props.activeValue);
    setSheetArea(null);
  }
  const sheet = props.tabs.find((tab) => tab.area === sheetArea);
  usePickerBack(Boolean(sheet), () => setSheetArea(null));
  if (sheetArea !== null && !sheet) setSheetArea(null);
  const groups = new Map<string | undefined, PhoneTabOption[]>();
  for (const option of sheet?.options ?? []) {
    const group = groups.get(option.group) ?? [];
    group.push(option);
    groups.set(option.group, group);
  }

  const headings = [...groups.keys()].filter((label) => label !== undefined);
  const choose = (option: PhoneTabOption): void => {
    setSheetArea(null);
    if (option.value !== props.activeValue) props.onSelect(option.value);
  };

  return (
    <>
      <nav
        {...stylex.props(s.bar)}
        aria-label="Studio sections"
        data-studio-tab-bar=""
      >
        {props.tabs.map((tab) => {
          const content = (
            <>
              <span {...stylex.props(s.icon, tab.active && s.iconActive)}>
                <StudioAreaMark area={tab.area} />
                {tab.attention > 0 && (
                  <span {...stylex.props(s.light)} aria-hidden="true" />
                )}
              </span>
              <span {...stylex.props(s.label)}>
                {tab.label}
                {tab.opensSheet && (
                  <svg
                    {...stylex.props(s.disclosure)}
                    viewBox="0 0 12 12"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="m3 5 3 3 3-3" />
                  </svg>
                )}
              </span>
            </>
          );
          const common = {
            ...stylex.props(s.tab, tab.active && s.active),
            "aria-current": tab.active ? ("page" as const) : undefined,
            "aria-label":
              tab.attention > 0
                ? `${tab.label}, ${attentionLabel(tab.attention)}`
                : tab.label,
            "data-studio-tab": tab.area,
          };
          return tab.opensSheet ? (
            <button
              key={tab.area}
              {...common}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={sheet?.area === tab.area}
              aria-controls={sheet?.area === tab.area ? sheetId : undefined}
              onClick={(event) => {
                returnFocus.current = event.currentTarget;
                setSheetArea(tab.area);
              }}
            >
              {content}
            </button>
          ) : (
            <a
              key={tab.area}
              {...common}
              href={tab.main.href}
              onClick={(event) => {
                if (!isPlainLinkClick(event)) return;
                event.preventDefault();
                choose(tab.main);
              }}
            >
              {content}
            </a>
          );
        })}
      </nav>
      <Dialog
        open={sheet !== undefined}
        onOpenChange={(open) => {
          if (!open) setSheetArea(null);
        }}
      >
        <DialogContent
          ref={sheetContent}
          id={sheetId}
          className="studio-tab-sheet"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            const content = sheetContent.current;
            const destination =
              content?.querySelector<HTMLAnchorElement>(
                '[aria-current="page"]',
              ) ??
              content?.querySelector<HTMLAnchorElement>(
                "[data-studio-tab-option]",
              );
            if (destination) {
              event.preventDefault();
              destination.focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus.current?.focus();
          }}
        >
          <DialogHeader {...stylex.props(s.sheetHeader)}>
            {sheet?.area === "brain" && headings.length >= 3 ? (
              <div {...stylex.props(s.sheetTitle)}>
                <DialogTitle>{sheet.label}</DialogTitle>
                <select
                  aria-label="Jump to Brain group"
                  {...stylex.props(s.jump)}
                  value=""
                  onChange={(event) => {
                    const group = document.getElementById(
                      event.currentTarget.value,
                    );
                    const first = group?.closest("section")?.querySelector("a");
                    first?.focus({ preventScroll: true });
                    group?.scrollIntoView({ block: "start" });
                  }}
                >
                  <option disabled value="">
                    Jump to…
                  </option>
                  {[...groups.keys()].map(
                    (label, index) =>
                      label && (
                        <option key={label} value={`${sheetId}-${index}`}>
                          {label}
                        </option>
                      ),
                  )}
                </select>
              </div>
            ) : (
              <DialogTitle>{sheet?.label}</DialogTitle>
            )}
          </DialogHeader>
          <div {...stylex.props(s.sheetScroll)}>
            {[...groups].map(([label, options], index) => (
              <section
                key={label ?? "destinations"}
                {...stylex.props(s.sheetGroup)}
                aria-labelledby={label ? `${sheetId}-${index}` : undefined}
              >
                {label && (
                  <h3
                    id={`${sheetId}-${index}`}
                    {...stylex.props(s.groupLabel)}
                  >
                    {label}
                  </h3>
                )}
                <ul {...stylex.props(s.sheetList)}>
                  {options.map((option) => {
                    const current = option.value === props.activeValue;
                    return (
                      <li key={option.value}>
                        <a
                          href={option.href}
                          {...stylex.props(s.option, current && s.optionActive)}
                          aria-current={current ? "page" : undefined}
                          aria-label={
                            option.attention
                              ? `${option.accessibleLabel ?? option.label}, ${attentionLabel(option.attention)}`
                              : option.accessibleLabel
                          }
                          data-studio-tab-option={option.value}
                          onClick={(event) => {
                            if (!isPlainLinkClick(event)) return;
                            event.preventDefault();
                            choose(option);
                          }}
                        >
                          <span {...stylex.props(s.optionLabel)}>
                            {option.label}
                          </span>
                          {option.attention ? (
                            <span
                              {...stylex.props(
                                s.optionCount,
                                s.optionAttention,
                              )}
                            >
                              {attentionLabel(option.attention)}
                            </span>
                          ) : option.tally !== undefined ? (
                            <span {...stylex.props(s.optionCount)}>
                              {option.tally}
                            </span>
                          ) : null}
                          <span
                            {...stylex.props(s.optionMark)}
                            aria-hidden="true"
                          >
                            {current && (
                              <svg width="16" height="16" viewBox="0 0 16 16">
                                <path
                                  d="m3 8 3 3 7-7"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

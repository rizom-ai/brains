/** @jsxImportSource react */
import type { EntityStarter } from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import { newEntryStyles as s } from "./studio-new-entry.styles";
import { sentenceLabel } from "./ui-utils";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { chromeStyles } from "./studio-chrome.styles";

/**
 * The Library's New: an empty entry at once, or, for a type whose installed
 * packages offer starters, a choice of them and an empty entry.
 */
export function StudioNewEntry(props: {
  /** What one entry is called, such as "form". */
  entryLabel: string;
  starters: readonly EntityStarter[] | undefined;
  disabled: boolean;
  onCreate: (starter?: string) => void;
}): ReactElement {
  const { entryLabel, starters, disabled, onCreate } = props;
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const noun = sentenceLabel(entryLabel);
  const label = `New ${noun}`;
  const trigger = {
    "aria-label": label,
    title: label,
    disabled,
    xstyle: chromeStyles.createTrigger,
    children: (
      <>
        <span {...stylex.props(chromeStyles.phoneGone)}>{label}</span>
        <span
          {...stylex.props(chromeStyles.phoneOnly, chromeStyles.primaryFace)}
        >
          <StudioPhoneIcon name="create" />
        </span>
      </>
    ),
  };

  useEffect(() => {
    if (!open) return undefined;
    anchor.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    // A press anywhere else puts the choice away.
    const dismiss = (event: PointerEvent): void => {
      if (
        event.target instanceof Node &&
        !anchor.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return (): void => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  if (!starters?.length)
    return (
      <Button
        type="button"
        {...trigger}
        data-studio-library-new=""
        onClick={() => onCreate()}
      />
    );

  const choose = (starter?: string): void => {
    setOpen(false);
    onCreate(starter);
  };
  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ];
    const at = items.findIndex((item) => item === document.activeElement);
    const move = (to: number): void => {
      event.preventDefault();
      items[(to + items.length) % items.length]?.focus();
    };
    if (event.key === "ArrowDown") move(at + 1);
    else if (event.key === "ArrowUp") move(at - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(items.length - 1);
    else if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        anchor.current
          ?.querySelector<HTMLElement>("[data-studio-library-new]")
          ?.focus();
      }
      setOpen(false);
    }
  };

  return (
    <div ref={anchor} {...stylex.props(s.anchor)}>
      <Button
        type="button"
        {...trigger}
        data-studio-library-new=""
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
      />
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Start a new ${noun} from`}
          data-studio-new-entry-menu=""
          onKeyDown={onMenuKeyDown}
          {...stylex.props(s.menu)}
        >
          {starters.map((starter) => (
            <Choice
              key={starter.id}
              label={starter.label}
              description={starter.description}
              onChoose={() => choose(starter.id)}
            />
          ))}
          <Choice
            label={`Empty ${noun}`}
            description="Start from nothing and fill in every field."
            onChoose={() => choose()}
          />
        </div>
      )}
    </div>
  );
}

function Choice(props: {
  label: string;
  description: string;
  onChoose: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={props.onChoose}
      {...stylex.props(s.choice)}
    >
      <span {...stylex.props(s.choiceLabel)}>{props.label}</span>
      <span {...stylex.props(s.choiceDescription)}>{props.description}</span>
    </button>
  );
}

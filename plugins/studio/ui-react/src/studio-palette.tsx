/** @jsxImportSource react */
import { readRecentEntries } from "./recent-entries";
import * as stylex from "@stylexjs/stylex";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  NativeSelect,
} from "@brains/app-ui-react";
import { VisuallyHidden } from "radix-ui";
import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import type { StudioPalette as StudioPaletteResult } from "../../src/palette-contract";
import {
  paletteScopes,
  paletteSections,
  type PaletteScope,
  type PaletteRecent,
  stepActive,
  type PaletteCommand,
  type PaletteType,
} from "./palette-model";
import { useStudioApi } from "./studio-api-context";
import { errorMessage, studioPrincipalId } from "./ui-utils";
import { OPEN_STUDIO_PALETTE_EVENT } from "./palette-events";
import { paletteStyles as s } from "./studio-palette.styles";
import { usePhoneLayout, useShortLandscape } from "./use-phone-layout";
import { usePickerBack } from "./studio-picker-back";
import { StudioPhoneIcon } from "./studio-phone-icon";

// The keyboard may pan the visual viewport without resizing the page. Anchor
// the search field to its top, leaving the list independently scrollable.
function fitSearchSheet(node: HTMLDivElement | null): (() => void) | undefined {
  const viewport = window.visualViewport;
  if (!node || !viewport) return;
  const fit = (): void => {
    if (viewport.scale !== 1) return;
    node.style.setProperty("--dialog-top", `${viewport.offsetTop}px`);
    node.style.setProperty("--dialog-height", `${viewport.height}px`);
  };
  fit();
  viewport.addEventListener("resize", fit);
  viewport.addEventListener("scroll", fit);
  return () => {
    viewport.removeEventListener("resize", fit);
    viewport.removeEventListener("scroll", fit);
    node.style.removeProperty("--dialog-top");
    node.style.removeProperty("--dialog-height");
  };
}

/** Wait this long after typing before asking Studio, as the old palette did. */
const SEARCH_DELAY_MS = 150;

/**
 * ⌘K in Studio: what is open, what can be done, and where to go. Studio
 * answers the pages and entries for the signed-in caller, whatever their
 * role; the palette adds what the page itself can do.
 */
export function StudioPalette(props: {
  types: readonly PaletteType[];
  hasChat: boolean;
  openEntry: Parameters<typeof paletteSections>[0]["openEntry"];
  /** Does what was chosen; a page's action may fail, which the palette says. */
  onCommand: (command: PaletteCommand) => void | Promise<void>;
}): ReactElement {
  const api = useStudioApi();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // A phone on its side can be wider than the phone breakpoint, but its
  // keyboard leaves much less space for matches than it does in portrait.
  const phone = usePhoneLayout(true);
  const sideways = useShortLandscape() && phone;
  const field = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<PaletteScope>("All");
  const [related, setRelated] = useState(false);
  const scope = related ? "Entries" : phone ? filter : "All";
  const title = related ? "Search saved entries" : "Search or run a command";
  const [attempt, setAttempt] = useState(0);
  const [remote, setRemote] = useState<StudioPaletteResult | "failed" | null>(
    null,
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const openWhenReady = useRef(false);
  const resetSearch = (value: string): void => {
    openWhenReady.current = false;
    setQuery(value);
    setActiveId(null);
    setRemote(null);
    setFailure(null);
  };

  // ⌘K anywhere, and the chrome's chip, open it.
  useEffect(() => {
    const keydown = (event: globalThis.KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.key.toLowerCase() !== "k" ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      setRelated(false);
      setFilter("All");
      resetSearch("");
      setOpen((current) => !current);
    };
    const chip = (event: Event): void => {
      const question =
        event instanceof CustomEvent && typeof event.detail === "string"
          ? event.detail
          : null;
      setRelated(question !== null);
      resetSearch(question ?? "");
      setOpen(true);
    };
    window.addEventListener("keydown", keydown);
    window.addEventListener(OPEN_STUDIO_PALETTE_EVENT, chip);
    return (): void => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener(OPEN_STUDIO_PALETTE_EVENT, chip);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let current = true;
    const timer = window.setTimeout(() => {
      const request = related
        ? api.fetchRelatedEntries(query)
        : api.fetchPalette(query);
      request
        .then((result) => {
          if (current) setRemote(result);
        })
        .catch(() => {
          if (current) setRemote("failed");
        });
    }, SEARCH_DELAY_MS);
    return (): void => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [api, open, query, attempt, related]);

  // Resolve only while idle. Never show stored titles or reuse a previous lookup.
  const principal = studioPrincipalId();
  const [resolved, setResolved] = useState<{
    owner: string;
    items: PaletteRecent[];
  } | null>(null);
  const idle = open && !related && !query.trim();
  useEffect(() => {
    if (!open) return;
    const recheck = (): void => {
      openWhenReady.current = false;
      setActiveId(null);
      setResolved(null);
      setRemote(null);
      setAttempt((value) => value + 1);
    };
    window.addEventListener("studio:recheck-access", recheck);
    return (): void =>
      window.removeEventListener("studio:recheck-access", recheck);
  }, [open]);
  useEffect(() => {
    setResolved(null);
    if (!idle || !principal) return;
    const locations = readRecentEntries();
    if (!locations.length) return;
    let current = true;
    void api
      .fetchRecentEntries(principal, locations)
      .then(({ groups }) => {
        if (!current || principal !== studioPrincipalId()) return;
        const items =
          groups.find((group) => group.id === "entries")?.items ?? [];
        setResolved({
          owner: principal,
          items: items.map(({ id, title, href, sub }) => ({
            key: id,
            title,
            href,
            sub,
          })),
        });
      })
      .catch(() => {
        /* Recent is optional. */
      });
    return (): void => {
      current = false;
    };
  }, [api, idle, principal, attempt]);
  const recent =
    idle && resolved && resolved.owner === principal
      ? resolved.items
      : undefined;
  const sections = useMemo(
    () =>
      paletteSections({
        query,
        scope,
        types: props.types,
        hasChat: props.hasChat,
        openEntry: props.openEntry,
        remote: remote === "failed" ? null : remote,
        recent,
      }),
    [query, scope, props.types, props.hasChat, props.openEntry, remote, recent],
  );
  const items = sections.flatMap((section) => section.items);
  const searching = remote === null && !!query.trim();
  // Don't preselect an action that runs immediately, or send an unsuccessful
  // lookup to Chat. Both remain available by click or arrow key.
  const canDefault =
    !searching && remote !== "failed" && items[0]?.command.kind !== "run";
  const activeIndex = activeId
    ? items.findIndex((item) => item.id === activeId)
    : canDefault
      ? 0
      : -1;
  const active = items[activeIndex];
  const select = (id: string | null): void => {
    openWhenReady.current = false;
    setActiveId(id);
  };
  const close = (): void => {
    setOpen(false);
    setRelated(false);
    setFilter("All");
    resetSearch("");
  };
  usePickerBack(open, close);
  const choose = (command: PaletteCommand): void => {
    if (command.kind !== "run") {
      close();
      void props.onCommand(command);
      return;
    }
    if (running) return;
    // A page's action runs before the palette closes, so a failure is said here.
    setRunning(command.actionId);
    setFailure(null);
    Promise.resolve(props.onCommand(command))
      .then(close)
      .catch((error: unknown) => setFailure(errorMessage(error)))
      .finally(() => setRunning(null));
  };
  // A fast Enter may open a result, never run a command or replace a chat
  // draft before the person has seen what matched.
  const openResult = useEffectEvent(() => {
    if (!openWhenReady.current) return;
    openWhenReady.current = false;
    const section = sections[0]?.id;
    if (
      active?.command.kind === "open" &&
      (section === "pages" || section === "entries")
    )
      choose(active.command);
  });
  useEffect(() => {
    if (open && remote !== null) openResult();
  }, [open, remote]);
  useEffect(() => {
    if (open && active)
      document
        .getElementById(`${listId}-${activeIndex}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, active?.id, listId]);
  // On rotation the keyboard may take a second pass to settle, after the
  // selection is already in place. Keep it in view as the list shrinks.
  useEffect(() => {
    if (!open || !sideways) return;
    const list = document.getElementById(listId);
    if (!list) return;
    const observer = new ResizeObserver(() => {
      list
        .querySelector('[aria-selected="true"]')
        ?.scrollIntoView({ block: "nearest" });
    });
    observer.observe(list);
    return (): void => observer.disconnect();
  }, [open, sideways, listId]);
  const keydown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const down = event.key === "ArrowDown";
      const index = stepActive(
        activeIndex < 0 && !down ? 0 : activeIndex,
        down ? 1 : -1,
        items.length,
      );
      select(items[index]?.id ?? null);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active) choose(active.command);
      else if (searching) openWhenReady.current = true;
    }
  };

  const changeScope = (name: PaletteScope): void => {
    select(null);
    setFilter(name);
    field.current?.focus();
  };
  // Keep the input mounted across rotation. Only the scope control changes.
  const scopes = phone && !related && !sideways && (
    <div role="group" aria-label="Search in" {...stylex.props(s.scopes)}>
      {paletteScopes.map((name) => (
        <button
          key={name}
          type="button"
          {...stylex.props(s.control, s.scope)}
          aria-pressed={scope === name}
          onClick={() => changeScope(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
  const message = stylex.props(s.empty, sideways && s.shortMessage);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        data-studio-palette=""
        ref={phone ? fitSearchSheet : undefined}
        showCloseButton={!phone}
        fullScreen={phone}
        {...stylex.props(!phone && s.content)}
      >
        {/* The field says what this is; the title is for assistive tech. */}
        <VisuallyHidden.Root>
          <DialogTitle>{title}</DialogTitle>
        </VisuallyHidden.Root>
        <div
          {...stylex.props(
            s.field,
            phone && s.touchField,
            sideways && s.shortField,
          )}
        >
          {phone && <StudioPhoneIcon name="search" size={20} />}
          <input
            ref={field}
            enterKeyHint="search"
            {...stylex.props(s.input, phone && s.touchInput)}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={
              items[activeIndex] ? `${listId}-${activeIndex}` : undefined
            }
            aria-label={title}
            placeholder={
              related
                ? "Search saved entries…"
                : phone
                  ? "Search Studio…"
                  : "Search or do…"
            }
            value={query}
            autoFocus
            onChange={(event) => resetSearch(event.currentTarget.value)}
            onKeyDown={keydown}
          />
          {phone && query && (
            <button
              type="button"
              aria-label="Clear search"
              {...stylex.props(s.control)}
              onClick={() => {
                resetSearch("");
                field.current?.focus();
              }}
            >
              ×
            </button>
          )}
          {sideways && !related && (
            <NativeSelect
              aria-label="Search in"
              value={scope}
              xstyle={s.scopePicker}
              onChange={(event) => {
                const name = paletteScopes[event.currentTarget.selectedIndex];
                if (name) changeScope(name);
              }}
            >
              {paletteScopes.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          )}
          {phone && (
            <button
              type="button"
              {...stylex.props(s.control, s.cancel, sideways && s.shortCancel)}
              onClick={close}
            >
              Cancel
            </button>
          )}
        </div>
        {related && (
          <p {...message}>
            These matches weren’t cited in the answer.
            {!sideways && " Try a shorter search to see different results."}
          </p>
        )}
        {scopes}
        {(running ?? failure) && (
          <p {...message} role="status">
            {running ? "Running…" : failure}
          </p>
        )}
        {searching && (
          <p role="status" {...message}>
            Searching…
          </p>
        )}
        {remote === "failed" && (
          <p role="status" {...message}>
            {related
              ? "Couldn’t search saved entries."
              : "Couldn’t search pages and entries."}{" "}
            <button
              type="button"
              {...stylex.props(s.control, s.cancel)}
              onClick={() => {
                select(null);
                setRemote(null);
                setAttempt((value) => value + 1);
                field.current?.focus();
              }}
            >
              Retry
            </button>
          </p>
        )}
        <div
          {...stylex.props(s.list, sideways && s.shortList)}
          id={listId}
          role="listbox"
          aria-busy={searching}
        >
          {items.length === 0 && remote !== null && remote !== "failed" ? (
            <p role="option" aria-disabled="true" {...message}>
              {related
                ? query.trim().length < 2
                  ? "Type at least two characters to search."
                  : "No close matches. Try a name or a shorter phrase."
                : query.trim()
                  ? `Nothing matches “${query.trim()}”.`
                  : scope === "Entries"
                    ? "Type to find an entry."
                    : "No results."}
            </p>
          ) : (
            sections.map((section) => (
              <div
                key={section.id}
                role="group"
                aria-labelledby={`${listId}-${section.id}`}
                {...stylex.props(s.section, sideways && s.shortSection)}
              >
                <div
                  id={`${listId}-${section.id}`}
                  role="presentation"
                  {...stylex.props(s.label, sideways && s.shortLabel)}
                >
                  {section.label}
                </div>
                {section.items.map((item) => {
                  const index = items.indexOf(item);
                  const sub =
                    item.sub ??
                    (sideways && section.label !== scope
                      ? section.label
                      : undefined);
                  return (
                    <div
                      key={item.id}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === activeIndex}
                      data-palette-item={item.id}
                      {...stylex.props(
                        s.item,
                        phone && s.touchItem,
                        sideways && s.shortItem,
                        index === activeIndex && s.active,
                      )}
                      onPointerMove={(event) => {
                        if (event.pointerType === "mouse") select(item.id);
                      }}
                      onClick={() => choose(item.command)}
                    >
                      <span {...stylex.props(s.title, phone && s.touchTitle)}>
                        {item.title}
                      </span>
                      {sub && (
                        <span {...stylex.props(s.sub, phone && s.touchSub)}>
                          {sub}
                        </span>
                      )}
                      {item.kbd && (
                        <kbd {...stylex.props(s.kbd)}>{item.kbd}</kbd>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

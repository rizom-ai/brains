/** @jsxImportSource react */
import { formLayoutStyles as formLayout } from "./operator-form-layout.styles";
import { actionLayoutStyles as actionLayout } from "./operator-action-layout.styles";
import { rendererLayoutStyles as rendererLayout } from "./operator-renderer-layout.styles";
import * as stylex from "@stylexjs/stylex";
import { stepped } from "@brains/utils/state-machine";
import type {
  RuntimeOperatorActionControl,
  RuntimePreparedConfirmation,
} from "@brains/sdk/internal/service-runtime";
import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { OperatorRendererHostContext } from "./operator-view-host";
import { plainRecord } from "./operator-action-values";
import type {
  OperatorControlVariant,
  OperatorJsonValue,
  OperatorViewComponents,
} from "./operator-view-host";
import {
  operatorActionMachine,
  type ActionOutcome,
  type OperatorActionState,
} from "./operator-action-machine";

import { OperatorSource } from "./operator-source";
import {
  ActionResult,
  actionFailureMessage,
  presentedActionResult,
} from "./operator-action-result";
import {
  ActionFormFields,
  actionFormInput,
  clearSecretFormFields,
} from "./operator-action-form";

function isPreparedConfirmation(
  value: unknown,
): value is RuntimePreparedConfirmation {
  if (typeof value !== "object" || value === null) return false;
  return (
    "kind" in value &&
    value.kind === "prepared-confirmation" &&
    "token" in value &&
    typeof value.token === "string" &&
    "summary" in value &&
    typeof value.summary === "string" &&
    "expiresAt" in value &&
    typeof value.expiresAt === "string"
  );
}

/**
 * A launch action's destination, held to https before the browser moves: the
 * runtime checked it against the action's declared origins, and the host
 * refuses anything that could run in this page.
 */
function launchDestination(value: unknown): string | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("kind" in value) ||
    value.kind !== "launch" ||
    !("url" in value) ||
    typeof value.url !== "string"
  ) {
    return null;
  }
  try {
    const url = new URL(value.url);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    // An address that does not parse is not one to open.
    return null;
  }
}

function openExternally(url: string): void {
  window.location.assign(url);
}

/**
 * Confirmation remains marked; only the declared page primary gains emphasis.
 * Row controls and ordinary body actions stay subordinate to the content.
 */
function actionVariant(
  action: RuntimeOperatorActionControl,
  subordinate: boolean,
  primary: boolean,
): OperatorControlVariant {
  // Destroying, not asking for confirmation, makes an action a danger.
  if (action.destructive) return "danger";
  return subordinate ? "link" : primary ? "primary" : "secondary";
}

/** Input that says which version was read, rather than what is acted on. */
const isVersion = (name: string): boolean =>
  /^idempotencyKey$|revision$/i.test(name);

/** What a form acts on, whatever anyone changed about it since. */
function formTarget(action: RuntimeOperatorActionControl): string {
  const fields = new Set(action.form?.fields.map(({ name }) => name));
  return JSON.stringify([
    action.actionId,
    Object.entries(plainRecord(action.input) ?? {}).filter(
      ([name]) => !fields.has(name) && !isVersion(name),
    ),
  ]);
}

const RESTING: OperatorActionState = { kind: "resting", last: null };

/** A form someone is writing in, and the version of its subject they read. */
interface HeldForm {
  readonly target: string;
  readonly key: string;
  readonly versions: Readonly<Record<string, OperatorJsonValue>>;
  readonly original: RuntimeOperatorActionControl;
}

export function OperatorActionButton(props: {
  action: RuntimeOperatorActionControl;
  onAction: (action: RuntimeOperatorActionControl) => Promise<unknown>;
  subordinate?: boolean;
  primary?: boolean;
  components?: OperatorViewComponents | undefined;
  /** Offered only when the host has an unfinished form to discard. */
  onDiscardDraft?: (() => void) | undefined;
  formHint?: string | undefined;
  /** Its form open from the start: the page was reached to fill it in. */
  opened?: boolean | undefined;
  /**
   * One of a menu's actions: a form opens in place under its button, so the
   * menu keeps its title and every action stays a row alike.
   */
  inMenu?: boolean | undefined;
  /** It succeeded, with nothing to read here: the change is the feedback. */
  onDone?: (() => void) | undefined;
}): ReactElement {
  const host = useContext(OperatorRendererHostContext);
  const components = props.components ?? host.components;
  const { Button, ConfirmDialog, Disclosure } = components;
  const titleId = useId();
  // A refreshed disclosure gets a fresh request key for the next submit.
  // It is not a different form: keep the sheet and its one-time receipt open.
  // Only the React identity omits the key, never the submitted input.
  const inPlace = props.action.form?.presentation === "in-place";
  const identity =
    props.action.form?.presentation === "disclosure"
      ? plainRecord(props.action.input)
      : undefined;
  if (identity) delete identity["idempotencyKey"];
  // Someone else may change what the form is about while it is written in. It
  // then stays as it is, written against what was read, so nothing typed is
  // lost and nothing unread is overwritten.
  const [held, setHeld] = useState<HeldForm | null>(null);
  const target = formTarget(props.action);
  const holding = held?.target === target ? held : undefined;
  const actionKey =
    holding?.key ??
    `${props.action.actionId}:${JSON.stringify(identity ?? props.action.input)}`;
  const hold = (newDraft = false): void => {
    if (holding && !newDraft) return;
    setHeld({
      target,
      key: actionKey,
      original: props.action,
      versions: Object.fromEntries(
        Object.entries(plainRecord(props.action.input) ?? {}).flatMap(
          ([name, value]) =>
            value !== undefined && name !== "idempotencyKey" && isVersion(name)
              ? [[name, value]]
              : [],
        ),
      ),
    });
  };
  const mounted = useRef(true);
  const [state, show] = useState<OperatorActionState>(RESTING);
  // Known before the button renders again, so a second press starts nothing.
  const now = useRef(state);
  const move = (
    step: Parameters<typeof operatorActionMachine.next>[1],
    next: OperatorActionState,
  ): boolean => {
    now.current = stepped(operatorActionMachine, now.current, step, next);
    show(now.current);
    return now.current === next;
  };
  const pending = state.kind === "preparing" || state.kind === "running";
  const last = state.kind === "running" ? null : state.last;
  const asked =
    state.kind === "asking" || state.kind === "running" ? state.asked : null;
  const message = last?.message;
  const failed = last?.failed === true;
  const result = last?.result;
  // Bumped when a form succeeds with nothing to report: the form remounts
  // empty, and a disclosure closes, so the change itself is the feedback.
  const [completions, setCompletions] = useState(0);
  // A menu's form, open under its button.
  const [expanded, setExpanded] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return (): void => {
      mounted.current = false;
    };
  }, []);

  // A result is about the input it was given.
  useEffect(() => {
    const known = now.current;
    if (known.kind === "running" || !known.last?.result) return;
    now.current = { ...known, last: { ...known.last, result: null } };
    show(now.current);
  }, [actionKey]);

  /** Do it, and answer what to read here about it, if anything. */
  const perform = async (
    invocation: RuntimeOperatorActionControl,
  ): Promise<ActionOutcome | null> => {
    const output = await props.onAction(invocation);
    if (mounted.current && !inPlace) setHeld(null);
    if (invocation.launch) {
      const destination = launchDestination(output);
      if (!destination) {
        throw new Error(
          "This action did not answer with a safe address to open",
        );
      }
      (host.onExternalLaunch ?? openExternally)(destination);
      return null;
    }
    const presented = presentedActionResult(invocation, output);
    if (mounted.current && inPlace && !presented) setHeld(null);
    if (
      presented &&
      !invocation.form &&
      components.persistButtonResults &&
      host.onDetachedActionResult
    ) {
      // Query invalidation can remove the initiating button either side of
      // this promise resolving. Use the same receipt in both cases.
      host.onDetachedActionResult(presented);
      props.onDone?.();
      return null;
    }
    if (!mounted.current) {
      if (presented) host.onDetachedActionResult?.(presented);
      props.onDone?.();
      return null;
    }
    if (!presented && invocation.form) {
      setCompletions((count) => count + 1);
      setExpanded(false);
      props.onDone?.();
      return null;
    }
    const accepted =
      typeof output === "object" &&
      output !== null &&
      "accepted" in output &&
      output.accepted === true;
    // Without something to read here, the change is the feedback.
    if (!accepted && !presented) props.onDone?.();
    return {
      failed: false,
      // A returned result may describe a refusal. Let it speak for
      // itself instead of announcing success above it.
      message: accepted ? "Request accepted." : presented ? "" : "Completed.",
      result: presented,
    };
  };

  const run = async (
    invocation: RuntimeOperatorActionControl,
  ): Promise<void> => {
    const answered = now.current.kind === "asking" ? now.current.asked : null;
    if (!move("run", { kind: "running", asked: answered })) return;
    const outcome = await perform(invocation).catch(
      (error: unknown): ActionOutcome => ({
        failed: true,
        message: actionFailureMessage(error),
        result: null,
      }),
    );
    move("settle", { kind: "resting", last: outcome });
  };

  const start = async (
    invocation: RuntimeOperatorActionControl,
  ): Promise<void> => {
    const confirmation = invocation.confirmation;
    if (confirmation?.kind === "static") {
      move("ask", {
        kind: "asking",
        asked: { summary: confirmation.message, invocation },
        last,
      });
      return;
    }
    if (confirmation?.kind !== "prepared") {
      await run(invocation);
      return;
    }
    const earlier = result ?? null;
    const kept = earlier && { failed: false, message: "", result: earlier };
    if (!move("prepare", { kind: "preparing", last: kept })) return;
    try {
      const prepared = await props.onAction({
        ...invocation,
        invocation: { mode: "prepare" },
      });
      if (!isPreparedConfirmation(prepared)) {
        throw new Error("Invalid prepared confirmation");
      }
      move("ask", {
        kind: "asking",
        asked: {
          summary: prepared.summary,
          invocation: {
            ...invocation,
            invocation: { mode: "execute", token: prepared.token },
          },
        },
        last: kept,
      });
    } catch (error) {
      move("settle", {
        kind: "resting",
        last: {
          failed: true,
          message: actionFailureMessage(error),
          result: earlier,
        },
      });
    }
  };

  const dismissResult = (): void => {
    setHeld(null);
    move("clear", RESTING);
    setCompletions((count) => count + 1);
  };
  const ActionControl = props.action.form ? "div" : "span";
  const quick =
    components.compactMatrix === true &&
    props.action.form?.presentation !== "disclosure" &&
    props.action.form?.fields.length === 1 &&
    props.action.form.fields[0]?.control === "text";
  const formStyles = stylex.props(formLayout.form, quick && formLayout.quick);
  const external = props.action.form && components.formState?.(props.action);
  const submitting = pending || external?.pending === true;
  const disabled =
    submitting || external?.disabled === true || props.action.disabled === true;
  const hint = props.formHint ?? external?.review;
  const submit = props.action.form && (
    <Button
      xstyle={formLayout.submit}
      type="submit"
      variant={actionVariant(
        props.action,
        props.subordinate === true,
        props.primary === true,
      )}
      disabled={disabled}
    >
      {submitting
        ? inPlace
          ? "Saving…"
          : "Working…"
        : (props.action.form.submitLabel ?? props.action.label)}
    </Button>
  );
  const actionForm = props.action.form ? (
    <form
      key={`${actionKey}:${completions}`}
      {...formStyles}
      data-action-form=""
      inert={inPlace && pending}
      onFocus={(event) => {
        if (!inPlace || !event.target.matches("input, textarea, select"))
          return;
        event.currentTarget
          .querySelector("[data-last-field]")
          ?.removeAttribute("data-last-field");
        event.target.setAttribute("data-last-field", "");
      }}
      onInput={(event) => {
        // Editing after checking an uncertain append starts a new draft
        // against the visible revision, without replacing the focused input.
        const newDraft = !!external?.review && !inPlace;
        if (newDraft) move("clear", RESTING);
        hold(newDraft);
        if (!inPlace || !holding) return;
        // Compare with what was opened, not a teammate's later revision.
        const form = event.currentTarget;
        const initial = plainRecord(holding.original.input);
        const data = new FormData(form);
        const changed = holding.original.form?.fields.some(
          ({ name, control }) =>
            control === "checkbox"
              ? data.has(name) !== (initial?.[name] === true)
              : data.has(name) &&
                data.get(name) !== String(initial?.[name] ?? ""),
        );
        form.toggleAttribute("data-unsaved", changed);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;
        const input = actionFormInput(
          props.action,
          new FormData(event.currentTarget),
        );
        clearSecretFormFields(props.action, event.currentTarget);
        void start({
          ...props.action,
          input: { ...input, ...holding?.versions },
        });
      }}
    >
      {hint && (
        <p role="status" {...stylex.props(formLayout.feedback)}>
          {hint}
        </p>
      )}
      <ActionFormFields
        action={inPlace && holding ? holding.original : props.action}
      />
      {props.onDiscardDraft ? (
        <div {...stylex.props(formLayout.feedback, actionLayout.group)}>
          {submit}
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => setDiscarding(true)}
          >
            Discard draft
          </Button>
        </div>
      ) : inPlace ? (
        <div {...stylex.props(formLayout.feedback, actionLayout.group)}>
          {submit}
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              dismissResult();
              setExpanded(false);
            }}
          >
            Cancel
          </Button>
        </div>
      ) : (
        submit
      )}
      {message && !external?.review && (
        <small
          className={[
            failed ? "status status-error" : "status",
            stylex.props(
              rendererLayout.message,
              quick && formLayout.feedback,
              failed && rendererLayout.error,
            ).className,
          ]
            .filter(Boolean)
            .join(" ")}
          data-tone={failed ? "error" : undefined}
          aria-live="polite"
        >
          {message}
        </small>
      )}
      {result &&
        (quick ? (
          <div {...stylex.props(formLayout.feedback)}>
            <ActionResult result={result} />
          </div>
        ) : (
          <ActionResult result={result} />
        ))}
    </form>
  ) : null;
  // A button outside the renderer (a page head's) hands its controls on to
  // the form it opens, which reads them from the host.
  return (
    <OperatorRendererHostContext.Provider value={{ ...host, components }}>
      <>
        <ActionControl
          {...stylex.props(
            rendererLayout.control,
            (quick || inPlace) && formLayout.full,
          )}
          data-control-engine={components.engine}
        >
          {props.action.form ? (
            inPlace && !expanded ? (
              <WordsInPlace
                action={props.action}
                onEdit={() => {
                  hold();
                  setExpanded(true);
                }}
              />
            ) : props.action.form.presentation === "disclosure" &&
              props.inMenu ? (
              <>
                <Button
                  type="button"
                  variant={actionVariant(props.action, false, false)}
                  aria-expanded={expanded}
                  disabled={props.action.disabled === true}
                  onClick={() => setExpanded((open) => !open)}
                >
                  {props.action.label}
                </Button>
                {expanded && actionForm}
              </>
            ) : props.action.form.presentation === "disclosure" ? (
              <Disclosure
                key={`${actionKey}:${completions}`}
                className="declarative-action-disclosure"
                presentation="action"
                triggerVariant={props.primary ? "primary" : undefined}
                title={props.action.label}
                triggerLabel={props.action.label}
                {...(props.opened && !completions ? { defaultOpen: true } : {})}
                onOpenChange={(open) => {
                  if (!open && result) dismissResult();
                }}
              >
                {result ? (
                  <ActionResult result={result} onDismiss={dismissResult} />
                ) : (
                  actionForm
                )}
              </Disclosure>
            ) : (
              actionForm
            )
          ) : (
            <Button
              type="button"
              xstyle={
                components.compactMatrix &&
                !props.inMenu &&
                formLayout.compactAction
              }
              variant={actionVariant(
                props.action,
                props.subordinate === true,
                props.primary === true,
              )}
              disabled={pending || props.action.disabled === true}
              onClick={() => void start(props.action)}
            >
              {pending ? "Working…" : props.action.label}
            </Button>
          )}
          {!props.action.form && message && (
            <small
              {...stylex.props(
                rendererLayout.message,
                failed && rendererLayout.error,
              )}
              aria-live="polite"
            >
              {message}
            </small>
          )}
          {!props.action.form && result && <ActionResult result={result} />}
        </ActionControl>
        {discarding && props.onDiscardDraft && (
          <ConfirmDialog
            mark="!"
            title="Discard draft?"
            titleId={titleId}
            cancelLabel="Keep editing"
            confirmLabel="Discard draft"
            onCancel={() => setDiscarding(false)}
            onConfirm={() => {
              setDiscarding(false);
              props.onDiscardDraft?.();
              dismissResult();
            }}
          >
            <p>This clears the unfinished form. You can’t undo this.</p>
          </ConfirmDialog>
        )}
        {asked && (
          <ConfirmDialog
            mark="!"
            title="Run this workspace action?"
            titleId={titleId}
            cancelLabel="Cancel"
            confirmLabel={pending ? "Working…" : "Confirm action"}
            pending={pending}
            onCancel={() => {
              if (state.kind === "asking")
                move("settle", { kind: "resting", last });
            }}
            onConfirm={() => void run(asked.invocation)}
          >
            <p>{asked.summary}</p>
          </ConfirmDialog>
        )}
      </>
    </OperatorRendererHostContext.Provider>
  );
}

export function Actions(props: {
  actions: readonly RuntimeOperatorActionControl[];
  onAction: (action: RuntimeOperatorActionControl) => Promise<unknown>;
  subordinate?: boolean;
  label?: string;
  triggerLabel?: string | undefined;
  align?: "end";
  /**
   * Subordinate actions go in a menu once there are several; what follows a
   * row's lead actions always does.
   */
  menu?: boolean | undefined;
}): ReactElement | null {
  const { Disclosure } = useContext(OperatorRendererHostContext).components;
  const [open, setOpen] = useState(false);
  if (props.actions.length === 0) return null;
  const grouped =
    props.subordinate === true && (props.menu ?? props.actions.length > 1);
  const layout = stylex.props(
    grouped ? actionLayout.menu : actionLayout.group,
    props.align === "end" && actionLayout.end,
  );
  const content = (
    <div {...layout} data-actions="">
      {props.actions.map((action, index) => (
        <OperatorActionButton
          key={`${action.actionId}:${action.capabilityId ?? "static"}:${index}`}
          action={action}
          onAction={props.onAction}
          subordinate={props.subordinate === true && !grouped}
          inMenu={grouped}
          onDone={() => setOpen(false)}
        />
      ))}
    </div>
  );
  return grouped ? (
    <Disclosure
      title={props.label ?? "Available actions"}
      triggerLabel={props.triggerLabel ?? "Options"}
      triggerVariant="link"
      className="operator-actions-options"
      open={open}
      onOpenChange={setOpen}
    >
      {content}
    </Disclosure>
  ) : (
    content
  );
}

/** The text an in-place form edits, read where it will be written. */
function WordsInPlace(props: {
  action: RuntimeOperatorActionControl;
  onEdit: () => void;
}): ReactElement {
  const { components } = useContext(OperatorRendererHostContext);
  const { Button, density } = components;
  const input = plainRecord(props.action.input) ?? {};
  const words = (props.action.form?.fields ?? []).flatMap((field) => {
    const value = input[field.name];
    return field.control === "textarea" && typeof value === "string" && value
      ? [{ name: field.name, value }]
      : [];
  });
  return (
    <>
      {words.map(({ name, value }) => (
        <OperatorSource key={name} text={value} density={density} prose />
      ))}
      <Button
        type="button"
        xstyle={formLayout.submit}
        variant="secondary"
        disabled={props.action.disabled === true}
        onClick={props.onEdit}
      >
        {props.action.label}
      </Button>
    </>
  );
}

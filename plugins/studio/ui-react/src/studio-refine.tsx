/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { ConfirmDialog, Textarea } from "@brains/app-ui-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactElement,
} from "react";
import { stepped } from "@brains/utils/state-machine";
import { ApiError, type EntitySummary, type EntityTypeInfo } from "./api";
import { studioKeys } from "./queries";
import {
  pickedInListOrder,
  refineNotice,
  refineQuestion,
  refineSiteWarning,
  togglePick,
  type RefineNotice,
  type RefineOutcome,
} from "./refine";
import {
  refineMachine,
  refineRead,
  type RefineProgress,
} from "./refine-machine";
import { useStudioApi } from "./studio-api-context";
import { refineStyles as s } from "./studio-refine.styles";
import { StudioStatus } from "./studio-status";
import { editorClassName as editorClass } from "./studio-editor.styles";
import { libraryStyles as library } from "./studio-library.styles";
import { entityPublicationState, entityTitle, sentenceLabel } from "./ui-utils";
import { getErrorMessage } from "@brains/utils/error";

/** How often the entry is read again while the brain writes it. */
const WRITING_POLL_MS = 3_000;

/**
 * The refine the person last confirmed, followed to its end by the entry the
 * brain writes, whatever list is on screen: a filter or another page may leave
 * it out. Its end is told in the collection it landed in, until the person
 * leaves that. The originals are historical by then, so their list and the
 * counts are read again too.
 */
export function useRefineOutcome(view: { entityType: string | null }): {
  notice: RefineNotice | null;
  confirmed(outcome: RefineOutcome): void;
} {
  const api = useStudioApi();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<RefineProgress>({ kind: "none" });
  const writing = progress.kind === "writing" ? progress.outcome : null;
  const { data: entry } = useQuery({
    queryKey: ["studio-refine", writing],
    queryFn: async (): Promise<{ read: EntitySummary | null }> => {
      if (!writing) return { read: null };
      try {
        const { targetType, entityId } = writing;
        return { read: await api.fetchEntity(targetType, entityId) };
      } catch (error) {
        if (error instanceof ApiError && error.status === 404)
          return { read: null };
        throw error;
      }
    },
    enabled: writing !== null,
    // Nothing announces it, and one read that fails is followed by another.
    refetchInterval: WRITING_POLL_MS,
    staleTime: 0,
    gcTime: 0,
  });

  const notice = refineNotice(progress, view.entityType);
  const { kind } = progress;
  const told = notice !== null && kind !== "writing";

  useEffect(() => {
    if (!entry || !writing) return;
    setProgress((now) => refineRead(now, entry.read));
  }, [entry, writing]);

  const lists = progress.kind === "none" ? null : progress.outcome;
  useEffect(() => {
    if (!lists) return;
    for (const type of [lists.sourceType, lists.targetType])
      void queryClient.invalidateQueries({
        queryKey: studioKeys.entities(type),
      });
    void queryClient.invalidateQueries({ queryKey: studioKeys.navigation() });
  }, [kind, lists, queryClient]);

  useEffect(() => {
    if (!told) return undefined;
    return (): void =>
      setProgress((now) =>
        stepped(refineMachine, now, "putAway", { kind: "none" }),
      );
  }, [told]);

  const confirmed = useCallback(
    (outcome: RefineOutcome): void =>
      setProgress((now) =>
        stepped(refineMachine, now, "confirm", { kind: "writing", outcome }),
      ),
    [],
  );

  return { notice, confirmed };
}

/** What the library needs to offer Refine on the collection it shows. */
export interface StudioRefine {
  /** Whether this collection's entries can be refined by this person. */
  available: boolean;
  /** The picked ids, in the order the list shows them. */
  picked: readonly string[];
  toggle(id: string): void;
  clear(): void;
  /** Whether the confirmation is open. */
  asking: boolean;
  ask(): void;
  closeAsk(): void;
  /** A refine was confirmed: its placeholder is being written. */
  confirmed(entityId: string): void;
  /** The brain refused: the confirmation closes and its reason is shown. */
  refused(why: string): void;
  /** Why the brain refused the last refine asked for here, if it did. */
  refusal: string | null;
}

/**
 * Picking in the collection the library shows. The picks belong to one
 * page of one collection; a confirmed refine is handed on to whoever
 * follows it to its end.
 */
export function useStudioRefine(view: {
  activeType: EntityTypeInfo | undefined;
  entityType: string | null;
  entities: readonly EntitySummary[] | null;
  entityOffset: number;
  entryLabel: string;
  collectionLabel: string;
  onConfirmed: ((outcome: RefineOutcome) => void) | undefined;
}): StudioRefine {
  const { activeType, entityType, entities, entityOffset, onConfirmed } = view;
  const [picks, setPicks] = useState<readonly string[]>([]);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const target = activeType?.refinesInto;

  // Picks belong to the page of the collection they were made on.
  useEffect(() => {
    setPicks([]);
    setAsking(false);
    setRefusal(null);
  }, [entityType, entityOffset]);

  const refused = useCallback((why: string): void => {
    setRefusal(why);
    setAsking(false);
  }, []);

  const picked = useMemo(
    () => pickedInListOrder(picks, entities ?? []),
    [picks, entities],
  );

  const confirmed = useCallback(
    (entityId: string): void => {
      if (!entityType || !target) return;
      onConfirmed?.({
        sourceType: entityType,
        entryLabel: view.entryLabel,
        sourceLabel: view.collectionLabel,
        count: picked.length,
        targetType: target.entityType,
        targetLabel: target.label,
        entityId,
      });
      setPicks([]);
      setAsking(false);
    },
    [
      entityType,
      target,
      picked.length,
      view.entryLabel,
      view.collectionLabel,
      onConfirmed,
    ],
  );

  return {
    available: target !== undefined,
    picked,
    toggle: (id): void => {
      setRefusal(null);
      setPicks((current) => togglePick(current, id));
    },
    clear: (): void => {
      setRefusal(null);
      setPicks([]);
    },
    asking,
    ask: (): void => {
      setRefusal(null);
      setAsking(true);
    },
    closeAsk: (): void => setAsking(false),
    confirmed,
    refused,
    refusal,
  };
}

/**
 * The mark a row is picked with: it stands where the row's number stands,
 * and is the number until the row is hovered, focused or others are picked.
 */
export function RefineMark(props: {
  index: string;
  title: string;
  picked: boolean;
  onToggle: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={props.picked}
      aria-label={`Pick ${props.title}`}
      data-studio-pick=""
      {...stylex.props(s.mark)}
      onClick={props.onToggle}
    >
      <span className={editorClass("", library.index, s.number)}>
        {props.index}
      </span>
      <span
        aria-hidden="true"
        {...stylex.props(s.box, props.picked && s.boxPicked)}
      >
        {props.picked ? "✓" : ""}
      </span>
    </button>
  );
}

/** What Studio says where a confirmed refine lands. */
export function RefineNoticeLine(props: {
  notice: RefineNotice | null;
}): ReactElement | null {
  if (!props.notice) return null;
  return (
    <StudioStatus
      tone={
        props.notice.tone === "error"
          ? "error"
          : props.notice.tone === "success"
            ? "good"
            : undefined
      }
      className={editorClass("", s.notice)}
    >
      <span data-studio-refine-notice={props.notice.state}>
        {props.notice.text}
      </span>
    </StudioStatus>
  );
}

/**
 * The one confirmation: it asks the brain what refining these entries will
 * do, names each original and explains how it is kept. Nothing is
 * written before Refine. A refusal closes it and is reported in
 * the brain's own words, with nothing left to confirm.
 */
export function RefineDialog(props: {
  entityType: string;
  entryLabel: string;
  collectionLabel: string;
  /** What one refined entry is called, e.g. "Refined Note". */
  targetLabel: string;
  picked: readonly EntitySummary[];
  onCancel: () => void;
  onRefused: (why: string) => void;
  onConfirmed: (entityId: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const titleId = useId();
  const directionId = useId();
  const [approval, setApproval] = useState<Record<string, unknown> | null>(
    null,
  );
  const [direction, setDirection] = useState("");
  const [running, setRunning] = useState(false);
  const { entityType, picked, onConfirmed, onRefused } = props;
  const ids = useMemo(() => picked.map(({ id }) => id), [picked]);
  const count = picked.length;
  const siteWarning = refineSiteWarning(picked);

  // Ask the brain once the dialog opens: its answer is what Refine runs.
  useEffect(() => {
    let current = true;
    api.refine({ entityType, ids }).then(
      (answer) => {
        if (current && answer.status === "confirm") {
          setApproval(answer.approval);
        }
      },
      (error: unknown) => {
        if (current) onRefused(reason(error));
      },
    );
    return (): void => {
      current = false;
    };
  }, [api, entityType, ids, onRefused]);

  const run = (): void => {
    if (!approval || running) return;
    setRunning(true);
    const stated = direction.trim();
    const asked = { entityType, ids, ...(stated && { direction: stated }) };
    // The brain runs exactly what it approved, and it approved the picked
    // entries before any direction was stated: one stated since is asked for.
    const approved = stated
      ? api
          .refine(asked)
          .then((answer) =>
            answer.status === "confirm" ? answer.approval : approval,
          )
      : Promise.resolve(approval);
    approved
      .then((given) => api.refine({ ...asked, approval: given }))
      .then(
        (answer) => {
          if (answer.status === "queued") onConfirmed(answer.entityId);
          else setRunning(false);
        },
        (error: unknown) => onRefused(reason(error)),
      );
  };

  return (
    <ConfirmDialog
      mark="◇"
      title={refineQuestion(count, props.entryLabel, props.collectionLabel)}
      titleId={titleId}
      cancelLabel="Cancel"
      confirmLabel={
        running ? "Refining…" : approval === null ? "Checking…" : "Refine"
      }
      pending={running}
      onCancel={props.onCancel}
      onConfirm={run}
    >
      <p>
        The brain writes one {sentenceLabel(props.targetLabel)} from{" "}
        {count === 1 ? "it. The original stays" : "them. The originals stay"} as
        history, hidden from normal search. Existing links still work.
      </p>
      {siteWarning && <p {...stylex.props(s.siteWarning)}>{siteWarning}</p>}
      <ol {...stylex.props(s.picked)}>
        {picked.map((entity, index) => (
          <li key={entity.id} {...stylex.props(s.pickedItem)}>
            <span {...stylex.props(s.pickedIndex)}>
              {String(index + 1).padStart(2, "0")}
            </span>
            <span>{entityTitle(entity)}</span>
            {entityPublicationState(entity) === "published" && (
              <span {...stylex.props(s.pickedLive)}>on the site</span>
            )}
          </li>
        ))}
      </ol>
      <label htmlFor={directionId} {...stylex.props(s.direction)}>
        <span {...stylex.props(s.directionLabel)}>Direction · optional</span>
        <Textarea
          id={directionId}
          rows={2}
          maxLength={2000}
          placeholder="What should it focus on?"
          value={direction}
          disabled={running}
          onInput={(event) => setDirection(event.currentTarget.value)}
          onChange={(event) => setDirection(event.currentTarget.value)}
        />
      </label>
    </ConfirmDialog>
  );
}

/** Why the brain refused, in its own words. */
function reason(error: unknown): string {
  return getErrorMessage(error);
}

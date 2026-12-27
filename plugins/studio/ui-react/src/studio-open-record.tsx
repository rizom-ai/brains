/** @jsxImportSource react */
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useMemo, type ReactElement } from "react";
import type { OpenPage, OpenRecord, StudioAskState } from "./app-view-props";
import type { StudioWorkspaceQuery } from "./queries";
import type { EntityTypeInfo } from "./api";
import { pageQuery, readOnlyDraft } from "./ask-panel-model";
import { entityDetailQueryOptions } from "./queries";
import { useStudioApi } from "./studio-api-context";

const LazyAskBeside = lazy(async () => ({
  default: (await import("./studio-ask-beside")).StudioAskBeside,
}));

const LazyAskPanel = lazy(async () => ({
  default: (await import("./studio-ask-panel")).StudioAskPanel,
}));

/** Nothing of a page is a text to edit; what is on it changes by its actions. */
const NO_DRAFT = readOnlyDraft("");

/** Ask beside a page: about everything it shows, at the filters it stands on. */
export function AskBesidePage(props: {
  ask: StudioAskState;
  open: OpenPage;
  query: StudioWorkspaceQuery;
}): ReactElement {
  const { ask, open, query } = props;
  const subject = useMemo(
    () => ({
      kind: "page" as const,
      id: open.page,
      query: pageQuery(query),
    }),
    [open.page, query],
  );
  return (
    <Suspense fallback={null}>
      <LazyAskPanel
        key={open.page}
        chatApiPath={ask.chatApiPath}
        draftStore={ask.draftStore}
        subject={subject}
        title={open.title}
        typeLabel="page"
        draft={NO_DRAFT}
        selection={null}
        onClearSelection={() => undefined}
        fields={[]}
        agents={[]}
        onClose={() => ask.setOpen(false)}
      />
    </Suspense>
  );
}

/**
 * Ask beside what is open on a page: the person's own questions, and the
 * conversations others are in. The same panel an entry has in the editor.
 */
export function AskBesideRecord(props: {
  ask: StudioAskState;
  record: OpenRecord;
  types: readonly EntityTypeInfo[];
}): ReactElement {
  const { ask, record, types } = props;
  const entry = useQuery(
    entityDetailQueryOptions(useStudioApi(), record.entityType, record.id),
  );
  const type = types.find(({ entityType }) => entityType === record.entityType);
  return (
    <Suspense fallback={null}>
      <LazyAskBeside
        key={`${record.entityType}:${record.id}`}
        chatApiPath={ask.chatApiPath}
        draftStore={ask.draftStore}
        entityType={record.entityType}
        entityId={record.id}
        title={record.title}
        typeLabel={(type?.singularLabel ?? record.entityType).toLowerCase()}
        draft={readOnlyDraft(entry.data?.body ?? "")}
        selection={null}
        onClearSelection={() => undefined}
        fields={[]}
        agents={[]}
        onClose={() => ask.setOpen(false)}
        onOpenInChat={ask.openInChat}
        onMakeNote={ask.makeNote}
      />
    </Suspense>
  );
}

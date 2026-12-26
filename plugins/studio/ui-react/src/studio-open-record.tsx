/** @jsxImportSource react */
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, type ReactElement } from "react";
import type { StudioAskState } from "./app-view-props";
import type { EntityTypeInfo } from "./api";
import { entityDetailQueryOptions } from "./queries";
import { useStudioApi } from "./studio-api-context";

/** What is open on the page, whichever page that is. */
export interface OpenRecord {
  readonly entityType: string;
  readonly id: string;
  readonly title: string;
}

const LazyAskBeside = lazy(async () => ({
  default: (await import("./studio-ask-beside")).StudioAskBeside,
}));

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
        savedBody={entry.data?.body ?? ""}
        unsaved={false}
        selection={null}
        onClearSelection={() => undefined}
        fields={[]}
        agents={[]}
        onApply={() => "Open it in the editor to put this in."}
        onClose={() => ask.setOpen(false)}
        onOpenInChat={ask.openInChat}
        onMakeNote={ask.makeNote}
      />
    </Suspense>
  );
}

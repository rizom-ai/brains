import { useEffect, useMemo } from "react";
import type { StudioWorkspaceInfo } from "./api";
import type { OpenPage, OpenRecord } from "./app-view-props";
import type { OperatorOpenDetail } from "@brains/operator-view-react";

/**
 * What Ask is about on a page that is not the editor: the record open there,
 * and with nothing open the page itself, when the brain can read it. Studio is
 * told when that changes, and only then: it draws the page again each time.
 */
export function useAskSubject(input: {
  detail: Pick<OperatorOpenDetail, "title" | "record"> | null;
  active: Pick<StudioWorkspaceInfo, "id" | "label" | "asks"> | undefined;
  tell: ((beside: OpenRecord | OpenPage | null) => void) | undefined;
}): { record: OpenRecord | null; page: OpenPage | null } {
  const { detail, active, tell } = input;
  const title = detail?.title;
  const recordType = detail?.record?.entityType;
  const recordId = detail?.record?.id;
  const record = useMemo(
    () =>
      recordType !== undefined && recordId !== undefined
        ? { entityType: recordType, id: recordId, title: title ?? recordId }
        : null,
    [recordType, recordId, title],
  );
  const pageId = active?.asks && detail === null ? active.id : undefined;
  const pageTitle = active?.label ?? "";
  const page = useMemo(
    () => (pageId === undefined ? null : { page: pageId, title: pageTitle }),
    [pageId, pageTitle],
  );
  const beside = record ?? page;
  useEffect(() => {
    tell?.(beside);
    return (): void => tell?.(null);
  }, [tell, beside]);
  return { record, page };
}

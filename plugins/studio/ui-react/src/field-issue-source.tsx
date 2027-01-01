/** @jsxImportSource react */
import {
  createContext,
  useContext,
  useEffect,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import type { ValidationIssue } from "./api";

/**
 * Where a field's issues came from: a save the server refused, or the check a
 * new entry runs while it is written. Only the first is a "last save".
 */
export type FieldIssueOrigin = "save" | "check";

const FieldIssueOriginContext = createContext<FieldIssueOrigin>("save");

export function FieldIssueSource(props: {
  value: FieldIssueOrigin;
  children: ReactNode;
}): ReactElement {
  return (
    <FieldIssueOriginContext.Provider value={props.value}>
      {props.children}
    </FieldIssueOriginContext.Provider>
  );
}

export function useFieldIssueOrigin(): FieldIssueOrigin {
  return useContext(FieldIssueOriginContext);
}

/**
 * A refused save takes focus to the form's first field with an issue. A new
 * entry's check never does: it answers while someone types, often in another
 * field, and the rest of the word would go to the one it names.
 */
export function useFocusOnRefusedSave(
  field: RefObject<HTMLElement | null>,
  issues: readonly ValidationIssue[] | undefined,
  controlOf?: (field: HTMLElement) => HTMLElement | null,
): void {
  const origin = useFieldIssueOrigin();
  useEffect(() => {
    const node = field.current;
    if (
      origin !== "save" ||
      !node?.hasAttribute("data-studio-invalid-field") ||
      node !==
        node.closest("form")?.querySelector("[data-studio-invalid-field]")
    )
      return;
    (controlOf?.(node) ?? node).focus();
  }, [origin, issues, field, controlOf]);
}

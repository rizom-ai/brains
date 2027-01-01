/** @jsxImportSource react */
import { StudioActionStatus, StudioStatus } from "./studio-status";
import { Button, Input, Textarea, useAction } from "@brains/app-ui-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { studioEntityPath } from "../../src/studio-paths";
import type { EntitySummary as Row } from "./api";
import { getStudioRouterBasePath } from "./studio-router";
import { useStudioApi } from "./studio-api-context";
import {
  studioPrincipalId,
  studioPrincipalIsAdmin,
  entityTitle,
} from "./ui-utils";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";
import { type WorkType, type ReviewKind, workHeader } from "./work-drafts";
interface Props {
  type: WorkType;
  label: string;
  initial: string;
  body: string;
  brief?: Row;
  kind?: ReviewKind;
  date?: string;
}
export function WorkDraft(props: Props): ReactElement | null {
  const [open, show] = useState(false);
  const owner = studioPrincipalId();
  if (!owner || (!studioPrincipalIsAdmin() && props.type === "playbook"))
    return null;
  return open ? (
    <Edit {...props} key={owner} principal={owner} close={() => show(false)} />
  ) : (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => show(true)}
    >
      {props.label}
    </Button>
  );
}
function Edit({
  type,
  initial,
  body,
  brief,
  kind,
  principal,
  close,
  date,
}: Props & { principal: string; close: () => void }): ReactElement {
  const api = useStudioApi(),
    cache = useQueryClient();
  /** Asked for once. Ends with the id of the saved record. */
  const saving = useAction();
  const asked = saving.state.kind !== "resting";
  const admin = studioPrincipalIsAdmin();
  const [share, choose] = useState(!admin);
  const guide = type === "playbook";
  const nav = useQuery({
    queryKey: ["studio", "work-rights", principal],
    gcTime: 0,
    retry: false,
    queryFn: () => api.fetchNavigation(),
  });
  const allowed =
    !nav.isError &&
    nav.data?.types.find((t) => t.entityType === type)?.capabilities.canCreate;
  if (saving.state.kind === "done")
    return (
      <a
        href={studioEntityPath(
          getStudioRouterBasePath(),
          type,
          saving.state.said,
        )}
      >
        Open saved {type}
      </a>
    );
  return (
    <form
      className={css("", s.stack)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!allowed || asked || principal !== studioPrincipalId()) return;
        const data = new FormData(e.currentTarget);
        const title = String(data.get("title") ?? "").trim();
        if (!title || !data.has("confirm")) return;
        // Keep the draft visible after ambiguous writes and require a fresh review before another attempt.
        const failed = `Could not confirm the save. Check the ${type} list before trying again.`;
        await saving.run(
          async () => {
            const result = await api.createEntity({
              entityType: type,
              frontmatter: workHeader(
                type,
                title,
                share ? "shared" : "restricted",
                String(data.get("date") ?? ""),
                brief,
                kind,
              ),
              body: String(data.get("body") ?? ""),
            });
            if (principal !== studioPrincipalId()) return { failed };
            for (const key of ["project-home", "briefing-projects"])
              void cache.invalidateQueries({
                queryKey: ["studio", key, principal],
              });
            return { done: result.entityId };
          },
          { failed, saying: "Saving…" },
        );
      }}
    >
      <strong>
        New {type}
        {brief ? ` · ${entityTitle(brief)}` : ""}
      </strong>
      {!allowed && (
        <StudioStatus inline tone={nav.isLoading ? "busy" : "info"}>
          {nav.isLoading
            ? "Checking permissions…"
            : "You cannot create this record here."}
        </StudioStatus>
      )}
      <label>
        Title
        <Input
          name="title"
          required
          maxLength={160}
          defaultValue={initial.slice(0, 160)}
        />
      </label>
      {!guide && (
        <label>
          {type === "milestone"
            ? "Target date"
            : type === "review"
              ? "Period ending"
              : "Due date"}
          <Input
            type="date"
            name="date"
            defaultValue={date ?? ""}
            required={type === "milestone"}
          />
        </label>
      )}
      <label>
        Record text
        <Textarea name="body" rows={7} defaultValue={body} />
      </label>
      {admin && !guide && (
        <label>
          <input
            type="checkbox"
            checked={share}
            onChange={(e) => choose(e.target.checked)}
          />{" "}
          Share with the team
        </label>
      )}
      <small>
        {guide
          ? "Restricted draft only. Review and activate in Library before running."
          : "This is a separate record. Saving does not run the brain or post to the room. Remove private details before sharing."}
      </small>
      <label key={String(share)}>
        <input type="checkbox" name="confirm" required /> Save this {type}{" "}
        {share ? "for the whole team" : "for admins only"}
      </label>
      <div className={css("", s.line)}>
        <Button type="submit" size="sm" disabled={!allowed || asked}>
          Save {type}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={saving.running}
          onClick={close}
        >
          Cancel
        </Button>
      </div>
      <StudioActionStatus inline state={saving.state} />
    </form>
  );
}

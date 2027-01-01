/** @jsxImportSource react */
import { Button, Input, NativeSelect, Textarea } from "@brains/app-ui-react";
import { getErrorMessage } from "@brains/utils/error";
import { isRecord } from "@brains/utils/is-record";
import { stepped } from "@brains/utils/state-machine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import type { StudioNavigation, StudioMember } from "./api";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { studioPrincipalId, studioPrincipalIsAdmin } from "./ui-utils";
import { editorClassName as css } from "./studio-editor.styles";
import { home as s } from "./project-home.styles";
import {
  opportunityStartMachine,
  type OpportunityStart,
  type ProjectProposal,
} from "./opportunity-review-machine";
import { startOpportunityProject } from "./opportunity-start";
import { invalidateAfterWorkspaceAction } from "./queries";

const agenda = "opportunity-agenda:opportunities";
const board = "action-board:board";
export function OpportunityReview({
  id,
  principal,
  group,
  roster,
  hasBoard,
  opened,
  cancel,
}: {
  id: string;
  principal: string;
  group: StudioNavigation["groupings"][number];
  roster: StudioMember[];
  hasBoard: boolean;
  opened: (id: string) => void;
  cancel: () => void;
}): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  const [start, show] = useState<OpportunityStart>({ kind: "unprepared" });
  const move = (
    step: Parameters<typeof opportunityStartMachine.next>[1],
    next: OpportunityStart,
  ): void =>
    show((current) => stepped(opportunityStartMachine, current, step, next));
  const draft = "proposal" in start ? start.proposal : undefined;
  const failure = "failure" in start ? start.failure : undefined;
  const record = useQuery({
    queryKey: ["studio", "project-opportunity", principal, id],
    queryFn: () => api.fetchEntity("opportunity", id),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const entry = record.data;
  const name = String(entry?.frontmatter["title"] ?? "").slice(0, 160);
  const nextStep = entry?.frontmatter["nextStep"];
  const allowed = group.rules?.values;
  const [binding, setValue] = useState("");
  const cardsEnabled = hasBoard && group.types.includes("action-item");
  const creation = useQuery({
    queryKey: ["studio", "project-card-audience", principal],
    queryFn: () => api.fetchWorkspace(board, {}),
    enabled: cardsEnabled,
    gcTime: 0,
    retry: false,
    staleTime: Infinity,
  });
  const action = creation.data?.data.view.primaryAction;
  const audience =
    action?.actionId === "create" && isRecord(action.input)
      ? action.input["expectedVisibility"]
      : null;
  const visibility =
    audience === "shared" || audience === "restricted" ? audience : null;
  const sameAccount = (): boolean =>
    !!principal && principal === studioPrincipalId();
  const existing = entry?.frontmatter[group.field];
  if (record.isPending)
    return (
      <StudioStatus tone="busy" placement="section">
        Loading opportunity…
      </StudioStatus>
    );
  if (
    record.isError ||
    !entry ||
    entry.frontmatter["status"] !== "watch" ||
    (existing !== undefined && (!Array.isArray(existing) || existing.length))
  )
    return (
      <StudioStatus tone="error" placement="section">
        This opportunity is unavailable, already linked or no longer on Watch.
      </StudioStatus>
    );
  const prepare = async (): Promise<void> => {
    if (start.kind !== "unprepared" || !sameAccount()) return;
    move("prepare", { kind: "preparing" });
    try {
      const proposal = await api.runWorkspaceAction<ProjectProposal>(agenda, {
        actionId: "propose-project",
        input: { id, hash: entry.contentHash },
      });
      if (sameAccount()) move("propose", { kind: "proposed", proposal });
      else move("giveUp", { kind: "unprepared" });
    } catch {
      // A proposal saves nothing, so whatever went wrong it can be asked for again.
      move("giveUp", {
        kind: "unprepared",
        failure:
          "Couldn’t prepare a proposal. Reopen the opportunity and check it hasn’t changed.",
      });
    }
  };
  return (
    <div className={css("", s.form, s.stack)}>
      <h1 className={css("", s.heading)}>Go for it</h1>
      <p>{name}</p>
      {!draft ? (
        <>
          <p>
            Ask the brain to propose a goal and first tasks from this restricted
            record. Nothing is saved until you start the project.
          </p>
          <Button
            disabled={start.kind === "preparing"}
            onClick={() => void prepare()}
          >
            {start.kind === "preparing" ? "Preparing…" : "Propose a project"}
          </Button>
        </>
      ) : (
        <form
          className={css("", s.stack)}
          onSubmit={async (event) => {
            event.preventDefault();
            if (start.kind !== "proposed" || !sameAccount()) return;
            const { proposal } = start;
            const form = new FormData(event.currentTarget);
            const field = (key: string): string =>
              String(form.get(key) ?? "").trim();
            move("start", { kind: "starting", proposal });
            try {
              const newId = await startOpportunityProject(
                api,
                {
                  id,
                  hash: entry.contentHash,
                  field: group.field,
                  grouping: group.key,
                  value: binding,
                  title: field("title"),
                  goal: field("goal"),
                  carrier: field("carrier"),
                  visibility,
                  cards: proposal.cards.map((_, i) => ({
                    keep: form.has(`keep${i}`),
                    title: field(`task${i}`),
                  })),
                },
                sameAccount,
              );
              if (sameAccount()) opened(newId);
              move("end", { kind: "attempted", proposal });
            } catch (error) {
              move("end", {
                kind: "attempted",
                proposal,
                failure: getErrorMessage(
                  error,
                  "Check Projects before trying again.",
                ),
              });
            }
            await Promise.all([
              invalidateAfterWorkspaceAction(cache, board),
              cache.invalidateQueries({
                queryKey: ["studio", "project-list", principal],
              }),
            ]);
          }}
        >
          <label>
            Project name
            <Input name="title" defaultValue={name} required maxLength={160} />
          </label>
          <label>
            Goal
            <Textarea
              name="goal"
              defaultValue={draft.goal}
              required
              maxLength={2000}
              rows={3}
            />
          </label>
          {/* Only an admin names a carrier; a team member asks afterwards. */}
          {studioPrincipalIsAdmin() && (
            <label>
              Carried by
              <NativeSelect
                name="carrier"
                defaultValue={
                  roster.some((member) => member.id === principal)
                    ? principal
                    : ""
                }
              >
                <option value="">Without a carrier</option>
                {roster.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <label>
            Project grouping value
            {allowed ? (
              <NativeSelect
                value={binding}
                onChange={(e) => setValue(e.target.value)}
                required
              >
                <option value="">Choose a value</option>
                {allowed.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </NativeSelect>
            ) : (
              <Input
                required
                maxLength={160}
                value={binding}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </label>
          <p className={css("", s.small)}>
            Choose a new value or deliberately reuse one. The brief and
            opportunity stay restricted. Existing records with this exact value
            will appear in the project.
          </p>
          {cardsEnabled && typeof nextStep === "string" && nextStep.trim() ? (
            <p>
              Its next step, “{nextStep.trim()}”, will be in the project’s Tasks
              for whoever can read the opportunity.
            </p>
          ) : null}
          {visibility && draft.cards.length > 0 ? (
            <>
              <h2 className={css("", s.subheading)}>First tasks</h2>
              <p>
                Tasks are {visibility}.{" "}
                {visibility === "shared"
                  ? "The team can see each selected title and the project value. Tick only what you want to share."
                  : "Untick any tasks you don’t want."}
              </p>
              {draft.cards.map((title, i) => (
                <div key={i} className={css("", s.proposal)}>
                  <input
                    className={css("", s.pick)}
                    type="checkbox"
                    name={`keep${i}`}
                    aria-label={`Create task ${i + 1}`}
                    defaultChecked={visibility === "restricted"}
                  />
                  <Input
                    aria-label={`Task ${i + 1}`}
                    name={`task${i}`}
                    defaultValue={title}
                    maxLength={500}
                  />
                </div>
              ))}
            </>
          ) : (
            <p>No first tasks will be created.</p>
          )}
          <Button
            type="submit"
            disabled={start.kind !== "proposed" || creation.isFetching}
          >
            {start.kind === "starting" ? "Starting…" : "Start the project"}
          </Button>
        </form>
      )}
      {failure && <StudioStatus tone="error">{failure}</StudioStatus>}
      <Button
        variant="ghost"
        disabled={start.kind === "preparing" || start.kind === "starting"}
        onClick={cancel}
      >
        Back to Opportunities
      </Button>
    </div>
  );
}

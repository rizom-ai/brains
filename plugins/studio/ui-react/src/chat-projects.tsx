/** @jsxImportSource react */
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input,
  NativeSelect,
  Textarea,
  useAction,
} from "@brains/app-ui-react";
import { entityTypeLabel } from "@brains/utils/string-utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import { studioGroupingQuerySchema } from "../../src/grouping-query";
import { studioEntityPath, studioCollectionPath } from "../../src/studio-paths";
import { useStudioLinkNavigation } from "./studio-link-navigation";
import { isPlainLinkClick } from "./link-click";
import { getStudioRouterBasePath } from "./studio-router";
import { useStudioApi } from "./studio-api-context";
import { collectionMemberStyles as styles } from "./studio-collection-members.styles";
import { editorClassName as css } from "./studio-editor.styles";
import { StudioStatus } from "./studio-status";
import {
  entityTitle,
  studioPrincipalId,
  studioPrincipalIsAdmin,
} from "./ui-utils";
import Project, { type ProjectInput } from "./studio-project";
import { ApiError, type EntitySummary } from "./api";

type Props = Omit<ProjectInput, "title"> & { close: () => void };
const size = 20;
function Pager({
  offset,
  total,
  move,
}: {
  offset: number;
  total: number;
  move: (n: number) => void;
}): ReactElement | null {
  if (!offset && total <= size) return null;
  return (
    <div className={css("", styles.row)}>
      <Button
        disabled={!offset}
        onClick={() => move(Math.max(0, offset - size))}
      >
        Previous
      </Button>
      <span>
        {offset + 1}–{Math.min(offset + size, total)} of {total}
      </span>
      <Button
        disabled={offset + size >= total}
        onClick={() => move(offset + size)}
      >
        Next
      </Button>
    </div>
  );
}
function entryPath(entity: EntitySummary): string {
  return studioEntityPath(
    getStudioRouterBasePath(),
    entity.entityType,
    entity.id,
  );
}

export default function ChatProjects(props: Props): ReactElement {
  const api = useStudioApi();
  const principal = studioPrincipalId();
  const [id, open] = useState<string | null>(null);
  const [offset, move] = useState(0);
  const [creating, create] = useState(false);
  const navigation = useQuery({
    queryKey: ["studio", "project-settings", principal],
    queryFn: () => api.fetchNavigation(),
    gcTime: 0,
    retry: false,
  });
  const key = navigation.data?.projectGrouping;
  const group = navigation.data?.groupings.find((g) => g.key === key);
  const type = navigation.data?.types.find((t) => t.entityType === "project");
  const definitions = navigation.data?.types.find(
    (t) => t.entityType === "grouping-definitions",
  );
  const list = useQuery({
    queryKey: ["studio", "project-list", principal, offset],
    queryFn: () =>
      api.fetchEntities(
        "project",
        studioCollectionQuerySchema.parse({
          scope: "collection",
          offset,
          limit: size,
        }),
      ),
    enabled: !!type && !id,
    gcTime: 0,
    retry: false,
  });
  const back = (): void => {
    open(null);
    create(false);
  };
  return (
    <Dialog
      open
      onOpenChange={(show) => {
        if (!show) props.close();
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Projects</DialogTitle>
        <div className={css("", styles.stack)}>
          {navigation.isError || (!id && list.isError) ? (
            <StudioStatus
              tone="error"
              onRetry={() =>
                void (navigation.isError ? navigation : list).refetch()
              }
            >
              Could not load projects.
            </StudioStatus>
          ) : navigation.isPending ? (
            <StudioStatus tone="busy">Loading projects…</StudioStatus>
          ) : !type ? (
            <p>Projects aren’t available to this account.</p>
          ) : (
            <>
              {(id !== null || creating) && (
                <Button variant="ghost" onClick={back}>
                  ← All projects
                </Button>
              )}
              {id ? (
                <Brief
                  key={id}
                  {...props}
                  id={id}
                  grouping={group?.key}
                  allowed={group?.rules?.values}
                  assist={type.capabilities.canAssist}
                />
              ) : creating && group ? (
                <Create
                  grouping={group.key}
                  allowed={group.rules?.values}
                  opened={(next) => {
                    create(false);
                    open(next);
                  }}
                />
              ) : (
                <>
                  {group ? (
                    <div className={css("", styles.row)}>
                      <strong>{group.label}</strong>
                      {type.capabilities.canCreate && (
                        <Button onClick={() => create(true)}>
                          New project
                        </Button>
                      )}
                    </div>
                  ) : (
                    <p>
                      Project membership is unavailable.{" "}
                      {definitions?.capabilities.canUpdate ||
                      definitions?.capabilities.canCreate ? (
                        <a
                          className={css("", styles.link)}
                          href={studioCollectionPath(
                            getStudioRouterBasePath(),
                            "grouping-definitions",
                          )}
                        >
                          Check the project grouping in Groupings
                        </a>
                      ) : (
                        "Ask an administrator to check Groupings."
                      )}
                    </p>
                  )}
                  {list.isPending ? (
                    <StudioStatus tone="busy">Loading projects…</StudioStatus>
                  ) : list.data?.entities.length === 0 ? (
                    <p>
                      No projects here yet. Create a brief to bring related
                      tasks, documents and chats together.
                    </p>
                  ) : (
                    list.data?.entities.map((entry) => (
                      <div key={entry.id} className={css("", styles.row)}>
                        <Button variant="ghost" onClick={() => open(entry.id)}>
                          {entityTitle(entry)}
                        </Button>
                        <span className={css("", styles.count)}>
                          {String(entry.frontmatter["phase"])}
                        </span>
                      </div>
                    ))
                  )}
                  <Pager
                    offset={offset}
                    total={list.data?.total ?? 0}
                    move={move}
                  />
                </>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Create({
  grouping,
  allowed,
  opened,
}: {
  grouping: string;
  allowed: string[] | undefined;
  opened: (id: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  const principal = studioPrincipalId();
  const creating = useAction();
  const roster = useQuery({
    queryKey: ["studio", "project-roster", principal],
    queryFn: () => api.fetchMembers(),
    enabled: !!principal,
    gcTime: 0,
    retry: false,
  });
  const options = useQuery({
    queryKey: ["studio", "project-values", principal, grouping],
    enabled: !allowed,
    queryFn: ({ signal }) =>
      api.fetchGrouping(
        grouping,
        studioGroupingQuerySchema.parse({ limit: 100 }),
        signal,
      ),
    gcTime: 0,
    retry: false,
  });
  const choices =
    allowed ??
    (options.data?.kind === "catalog"
      ? options.data.values.map((item) => item.value)
      : []);
  return (
    <form
      className={css("", styles.stack)}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!principal || principal !== studioPrincipalId()) return;
        const data = new FormData(event.currentTarget);
        await creating.run(
          async () => {
            const { entityId } = await api.createEntity({
              entityType: "project",
              frontmatter: {
                title: data.get("title"),
                goal: data.get("goal"),
                ...(data.get("carrier")
                  ? { carrier: [data.get("carrier")] }
                  : {}),
                ...(data.get("nextStep")
                  ? { nextStep: data.get("nextStep") }
                  : {}),
                grouping,
                value: data.get("value"),
                phase: "planned",
                visibility: data.get("visibility"),
              },
              body: String(data.get("instructions") ?? ""),
            });
            if (principal !== studioPrincipalId()) return;
            void cache.invalidateQueries({
              queryKey: ["studio", "project-list", principal],
            });
            opened(entityId);
          },
          {
            failed: (cause) =>
              cause instanceof ApiError && cause.status === 409
                ? "That grouping value is unavailable. Check the project list or choose a different value."
                : cause instanceof ApiError && cause.status === 403
                  ? "You cannot create a brief at that visibility."
                  : "Could not confirm creation. Check the project list before retrying.",
          },
        );
      }}
    >
      <label>
        Project name
        <Input name="title" required maxLength={160} />
      </label>
      <label>
        Goal
        <Input name="goal" required maxLength={2000} />
      </label>
      <label>
        Grouping value
        {allowed ? (
          <NativeSelect name="value" required defaultValue="">
            <option value="" disabled>
              Choose a value
            </option>
            {choices.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <>
            <Input
              name="value"
              list="project-values"
              required
              maxLength={160}
            />
            <datalist id="project-values">
              {choices.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </>
        )}
      </label>
      <span className={css("", styles.count)}>
        Use the exact value on related tasks and documents. Renaming the project
        won’t change membership.
      </span>
      {studioPrincipalIsAdmin() && roster.data?.length && !roster.isError ? (
        <label>
          Carried by
          <NativeSelect name="carrier" defaultValue="">
            <option value="">Without a carrier</option>
            {roster.data.map((m) => (
              <option key={m.id} value={`user:${m.id}`}>
                {m.name}
              </option>
            ))}
          </NativeSelect>
        </label>
      ) : null}
      <label>
        Next step
        <Input name="nextStep" maxLength={500} />
      </label>
      <label>
        Working instructions
        <Textarea name="instructions" rows={3} maxLength={8000} />
      </label>
      <label>
        Brief visibility
        <NativeSelect name="visibility" defaultValue="shared">
          <option value="shared">Shared</option>
          <option value="restricted">Restricted</option>
        </NativeSelect>
      </label>
      {creating.failure && (
        <StudioStatus tone="error">{creating.failure}</StudioStatus>
      )}
      <Button type="submit" disabled={creating.running}>
        {creating.running ? "Creating…" : "Create project"}
      </Button>
    </form>
  );
}

function Brief(
  props: Props & {
    id: string;
    grouping: string | undefined;
    allowed: string[] | undefined;
    assist: boolean;
  },
): ReactElement {
  const api = useStudioApi();
  const principal = studioPrincipalId();
  const [offset, move] = useState(0);
  const [goal, setGoal] = useState("");
  const [selected, select] = useState<string[]>([]);
  const detail = useQuery({
    queryKey: ["studio", "project-brief", principal, props.id],
    queryFn: () => api.fetchEntity("project", props.id),
    gcTime: 0,
    retry: false,
  });
  const navigate = useStudioLinkNavigation();
  const entry = detail.isError ? undefined : detail.data;
  const link = (item: EntitySummary, label: string): ReactElement => (
    <a
      className={css("", styles.link)}
      href={entryPath(item)}
      onClick={(event) => {
        if (navigate && isPlainLinkClick(event)) {
          event.preventDefault();
          navigate(entryPath(item));
        }
      }}
    >
      {label}
    </a>
  );
  const value = entry?.frontmatter["value"];
  const key = props.grouping;
  const bound =
    !!key &&
    entry?.frontmatter["grouping"] === key &&
    typeof value === "string" &&
    (!props.allowed || props.allowed.includes(value));
  const page = useQuery({
    queryKey: ["studio", "project-members", principal, key, value, offset],
    enabled: bound,
    gcTime: 0,
    retry: false,
    queryFn: ({ signal }) => {
      if (!bound) throw new Error("Missing binding");
      return api.fetchGrouping(
        key,
        studioGroupingQuerySchema.parse({ value, offset, limit: size }),
        signal,
      );
    },
  });
  if (!entry)
    return detail.isPending ? (
      <StudioStatus tone="busy">Loading brief…</StudioStatus>
    ) : (
      <StudioStatus tone="error" onRetry={() => void detail.refetch()}>
        This project is unavailable.
      </StudioStatus>
    );
  const current = page.data;
  const resources =
    bound && !page.isError && current && "entities" in current
      ? { entities: current.entities, total: current.total }
      : undefined;
  const title = entityTitle(entry);
  const cards =
    resources?.entities.filter((item) => item.entityType === "action-item") ??
    [];
  const decisions =
    resources?.entities.filter((item) => item.entityType === "decision") ?? [];
  const completed = cards.filter(
    (item) => item.frontmatter["status"] === "done",
  ).length;
  const blocked = cards.filter(
    (item) => item.frontmatter["status"] === "blocked",
  ).length;
  return (
    <>
      <div className={css("", styles.row)}>
        <strong className={css("", styles.title)}>{title}</strong>
        {link(entry, "Open brief")}
      </div>
      <span className={css("", styles.count)}>
        {String(entry.frontmatter["phase"])} · {String(value)}
      </span>
      <p>{String(entry.frontmatter["goal"])}</p>
      {entry.body && (
        <details>
          <summary className={css("", styles.summary)}>
            Working instructions
          </summary>
          <div className={css("", styles.instructions)}>{entry.body}</div>
        </details>
      )}
      <strong>Resources{resources ? ` · ${resources.total}` : ""}</strong>
      {!bound ? (
        <p>Membership unavailable. The grouping or allowed values changed.</p>
      ) : page.isError ? (
        <StudioStatus tone="error" onRetry={() => void page.refetch()}>
          Could not load resources.
        </StudioStatus>
      ) : !resources ? (
        <StudioStatus tone="busy">Loading resources…</StudioStatus>
      ) : (
        <>
          {!resources.total && (
            <p>
              No visible resources yet. Add the value “{String(value)}” to a
              task or document in Groupings.
            </p>
          )}
          {(cards.length > 0 || decisions.length > 0) && (
            <div className={css("", styles.row)}>
              {resources.total > resources.entities.length && (
                <span>On this page</span>
              )}
              {!!cards.length && (
                <>
                  <span>
                    {completed} of {cards.length} tasks done
                  </span>
                  <strong>{blocked} blocked</strong>
                </>
              )}
              {!!decisions.length && (
                <span>Decisions · {decisions.length}</span>
              )}
            </div>
          )}
          {resources.entities.map((item) => (
            <div
              key={JSON.stringify([item.entityType, item.id])}
              className={css("", styles.row)}
            >
              {link(item, entityTitle(item))}
              <span className={css("", styles.count)}>
                {entityTypeLabel(item.entityType)} ·{" "}
                {String(item.frontmatter["status"] ?? "Saved")}
              </span>
            </div>
          ))}
          <Pager
            offset={offset}
            total={resources.total}
            move={(next) => {
              select([]);
              move(next);
            }}
          />
        </>
      )}
      {props.assist && (
        <Project
          {...props}
          title={title}
          entityType="project"
          entityId={entry.id}
          page={{
            entities: resources?.entities ?? [],
            count: resources?.total ?? 0,
          }}
          selected={selected}
          select={select}
          goal={goal}
          setGoal={setGoal}
        />
      )}
    </>
  );
}

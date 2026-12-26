/** @jsxImportSource react */
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input,
  NativeSelect,
  Textarea,
  useAppFetch,
} from "@brains/app-ui-react";
import { createChatClient } from "@brains/contracts/chat";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import {
  studioRoomPath,
  studioChatWorkspacePath,
} from "../../src/chat-workspace";
import { studioWorkspacePath } from "../../src/studio-paths";
import type { PlanAction } from "../../src/room-plan-contract";
import { collectionMemberStyles as s } from "./studio-collection-members.styles";
import { editorClassName as css } from "./studio-editor.styles";
import { useStudioApi } from "./studio-api-context";
import { entityTitle, studioPrincipalId } from "./ui-utils";
import { useStudioLinkNavigation } from "./studio-markdown";
import { getStudioRouterBasePath } from "./studio-router";
import { readBriefs, readProjectMembers } from "./project-home-model";
import { workCycle } from "./work-cycle";
import { BackgroundBrief } from "./background-brief";
import { RoomDelegation } from "./room-delegation";
import { attention } from "./room-attention";
import { focusOf, readRooms } from "./room-focus";

export default function Personal({
  apiPath,
  close,
}: {
  apiPath: string;
  close: () => void;
}): ReactElement {
  const owner = studioPrincipalId() ?? "";
  const api = useStudioApi();
  const fetch = useAppFetch();
  const navigate = useStudioLinkNavigation();
  const [tab, select] = useState("Briefing");
  const [preferences, compose] = useState<string>();
  const [approved, approve] = useState(false);
  const [id, choose] = useState("");
  const [topic, edit] = useState("");
  const [pending, wait] = useState(false);
  const [notice, tell] = useState("");
  const options = { retry: false, gcTime: 0, enabled: Boolean(owner) };
  const rooms = useQuery({
    ...options,
    queryKey: ["studio", "rooms", owner],
    queryFn: () => readRooms(api),
    refetchInterval: 15000,
  });
  const plan = useQuery({
    ...options,
    queryKey: ["studio", "for-you", owner],
    queryFn: () => api.roomPlan(owner, { kind: "read" }),
    refetchInterval: 60000,
  });
  const approvals = useQuery({
    ...options,
    queryKey: ["studio", "approval-list", owner],
    queryFn: async () => {
      const omissions: number[] = [];
      const page = await createChatClient({ apiPath, fetch }).listSessions(
        { limit: 100 },
        () => {
          omissions.push(1);
        },
      );
      return {
        items: page.filter((session) => session.pendingApprovals),
        limited: omissions.length > 0 || page.length === 100,
      };
    },
  });
  const projects = useQuery({
    ...options,
    queryKey: ["studio", "briefing-projects", owner],
    refetchInterval: 300000,
    queryFn: async ({ signal }) => {
      const nav = await api.fetchNavigation();
      if (
        !nav.projectGrouping ||
        !nav.types.some((t) => t.entityType === "project")
      )
        return [];
      const briefs = await readBriefs(api, nav.projectGrouping, signal);
      const result = [];
      for (const brief of briefs) {
        const members = await readProjectMembers(api, brief, signal);
        const latest =
          [brief, ...members].sort((a, b) =>
            b.updated.localeCompare(a.updated),
          )[0] ?? brief;
        result.push({
          id: brief.id,
          name: entityTitle(brief),
          rows: [brief, ...members],
          follow: workCycle(
            members,
            owner,
            new Date().toISOString().slice(0, 10),
          ).follow,
          latest: entityTitle(latest),
          at: Date.parse(latest.updated),
        });
      }
      return result.sort((a, b) => b.at - a.at);
    },
  });
  const data = plan.isError ? undefined : plan.data;
  const approvalPage = approvals.isError ? undefined : approvals.data;
  const since = data?.through ?? 0;
  const available = rooms.isError ? [] : (rooms.data?.rooms ?? []);
  const alerts = attention(available, focusOf, data?.rules ?? []);
  const targets = available.filter(
    (r) =>
      r.kind !== "brain" &&
      r.access === "ready" &&
      r.people.some((p) => p.is === "brain"),
  );
  const save = async (action: PlanAction): Promise<void> => {
    if (pending || studioPrincipalId() !== owner) return;
    wait(true);
    tell("");
    try {
      await api.roomPlan(owner, action);
      await plan.refetch();
      if (action.kind === "watch") edit("");
      if (action.kind === "profile") {
        compose(undefined);
        approve(false);
      }
      tell("Saved.");
    } catch {
      // A lost response may hide a successful write; ask for a refresh rather than resubmitting.
      tell(
        "Could not confirm this change. Refresh to check before trying again.",
      );
    } finally {
      wait(false);
    }
  };
  const link = (url: string, label: string): ReactElement => (
    <a
      className={css("", s.link)}
      href={url}
      onClick={(e) => {
        if (navigate && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          close();
          navigate(url);
        }
      }}
    >
      {label}
    </a>
  );
  const changes = alerts.filter((a) => a.item.sentAt > since);
  const projectChanges = projects.isError
    ? []
    : (projects.data?.filter((p) => p.at > since) ?? []);
  const latestSeen = Math.max(
    since,
    ...projectChanges.map((p) => p.at),
    ...changes.map((a) => a.item.sentAt),
  );
  const needs = alerts.filter(
    (a) => a.item.mentioned || a.reason === "Topic match",
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>For you</DialogTitle>
        <div className={css("", s.stack)}>
          <div className={css("", s.row)}>
            {[
              "Briefing",
              "Needs you",
              "Notifications",
              "Watches",
              "Assignments",
              "Preferences",
            ].map((label) => (
              <Button
                key={label}
                type="button"
                size="sm"
                variant={tab === label ? "secondary" : "ghost"}
                aria-pressed={tab === label}
                onClick={() => {
                  select(label);
                  tell("");
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          {rooms.isError && <p role="alert">Room activity unavailable.</p>}
          {plan.isError && (
            <p role="alert">
              Private settings unavailable. Watches and your last visit could
              not be loaded.
            </p>
          )}
          {tab === "Briefing" && (
            <>
              {data &&
              (data.monitoring ||
                (!projects.isError && projects.data?.length)) ? (
                <BackgroundBrief
                  key={data.monitoring?.id ?? "setup"}
                  plan={data}
                  projects={projects.isError ? [] : (projects.data ?? [])}
                  pending={pending}
                  save={save}
                  open={(p) =>
                    link(
                      `${studioWorkspacePath(getStudioRouterBasePath(), "studio:projects")}?${new URLSearchParams({ id: p.id })}`,
                      p.name,
                    )
                  }
                />
              ) : null}
              <strong>
                {since
                  ? `Since ${new Date(since).toLocaleString()}`
                  : "Your recent activity"}
              </strong>
              <p>
                {rooms.isError || rooms.isLoading ? "…" : changes.length} recent
                room alerts ·{" "}
                {projects.isError || projects.isLoading
                  ? "…"
                  : projectChanges.length}{" "}
                projects with updates · {approvalPage?.items.length ?? "…"}{" "}
                conversations awaiting approval
              </p>
              {projects.isError && (
                <p role="alert">Project updates unavailable.</p>
              )}
              {projectChanges.map((p) => (
                <div key={p.id}>
                  {link(
                    `${studioWorkspacePath(getStudioRouterBasePath(), "studio:projects")}?${new URLSearchParams({ id: p.id })}`,
                    p.name,
                  )}{" "}
                  · {p.latest}
                </div>
              ))}
              {data &&
                !projects.isError &&
                !rooms.isError &&
                !projects.isLoading &&
                !rooms.isLoading &&
                latestSeen > since && (
                  <Button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      void save({
                        kind: "visit",
                        revision: data.revision,
                        through: Math.min(data.observed, latestSeen),
                      })
                    }
                  >
                    Mark briefing reviewed
                  </Button>
                )}
              <small>
                Reviewing sets your briefing date only. It doesn’t mark rooms
                read.
              </small>
            </>
          )}
          {tab === "Preferences" && data && (
            <>
              <strong>Personal assistance</strong>
              <p>
                Describe your responsibilities, interests and preferred format.
                Stored privately with server encryption. Nothing is inferred.
                Used only when you select “Use my approved preferences” in a
                decision or meeting review.
              </p>
              <Textarea
                aria-label="My preferences"
                placeholder="I handle logistics. Lead with dates and delivery risks."
                value={preferences ?? data.profile}
                maxLength={600}
                onChange={(e) => {
                  compose(e.target.value);
                  approve(false);
                }}
              />
              <label>
                <input
                  type="checkbox"
                  checked={approved}
                  onChange={(e) => approve(e.target.checked)}
                />{" "}
                I approve saving this text for personal assistance.
              </label>
              <Button
                type="button"
                disabled={!approved || pending || !preferences?.trim()}
                onClick={() =>
                  void save({
                    kind: "profile",
                    revision: data.revision,
                    text: preferences ?? "",
                  })
                }
              >
                Save approved preferences
              </Button>
              {data.profile && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={() =>
                    void save({
                      kind: "profile",
                      revision: data.revision,
                      text: "",
                    })
                  }
                >
                  Forget preferences
                </Button>
              )}
            </>
          )}
          {tab === "Assignments" && data && (
            <RoomDelegation
              data={data}
              rooms={targets}
              save={save}
              pending={pending}
              refresh={() => void plan.refetch()}
            />
          )}
          {["Briefing", "Needs you", "Notifications"].includes(tab) && (
            <>
              {projects.isError && tab !== "Briefing" && (
                <p role="alert">Commitment checks unavailable.</p>
              )}
              {!projects.isError &&
                projects.data?.flatMap((p) =>
                  p.follow.map((card) => (
                    <div key={JSON.stringify([p.id, card.id])}>
                      {link(
                        `${studioWorkspacePath(getStudioRouterBasePath(), "studio:projects")}?${new URLSearchParams({ id: p.id })}`,
                        `Check commitment · ${p.name} · ${entityTitle(card)}`,
                      )}
                      <p>
                        Due soon, blocked or quiet for a week. Review the card
                        before following up.
                      </p>
                    </div>
                  )),
                )}
              {approvals.isError && <p role="alert">Approvals unavailable.</p>}
              {targets
                .filter((r) => data?.assignments?.includes(r.id))
                .map((r) => (
                  <Button
                    key={r.id}
                    type="button"
                    variant="secondary"
                    onClick={() => select("Assignments")}
                  >
                    Assignment · {r.name}
                  </Button>
                ))}
              {approvalPage?.items.map((item) => (
                <div key={item.id}>
                  {link(
                    studioChatWorkspacePath("", item.id),
                    `Review approval · ${item.title}`,
                  )}
                </div>
              ))}
              {approvalPage?.limited && (
                <small>
                  Only available conversations in the latest 100 are shown.
                </small>
              )}
              {tab === "Needs you" && (
                <small>
                  Recent questions and requests addressed to you. Check the
                  thread to see whether they’re resolved.
                </small>
              )}
              {(tab === "Briefing"
                ? changes
                : tab === "Needs you"
                  ? needs
                  : alerts
              ).map(({ room, item, reason }) => (
                <div key={JSON.stringify([room.id, item.id])}>
                  <strong>
                    {reason} · {room.name}
                  </strong>
                  <br />
                  {link(
                    studioRoomPath(room.id, item.id),
                    item.preview || "Open message",
                  )}
                </div>
              ))}
              <small>
                From the latest 20 events per room, respecting your notification
                settings. Muted rooms remain in Mentions.
              </small>
            </>
          )}
          {tab === "Watches" && data && (
            <>
              <strong>Watch a topic while Chat is closed</strong>
              <p>
                Check new messages in a room with the brain every 15 minutes for
                one day. Up to 96 AI checks per watch. The latest match stays
                here until the watch ends.
              </p>
              <NativeSelect
                aria-label="Room to watch"
                value={id}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Choose a room</option>
                {targets.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </NativeSelect>
              <Input
                aria-label="Topic"
                placeholder="Changes to the launch date"
                maxLength={120}
                value={topic}
                onChange={(e) => edit(e.target.value)}
              />
              <Button
                type="button"
                disabled={
                  pending ||
                  !topic.trim() ||
                  !targets.some((r) => r.id === id) ||
                  data.rules.length >= 4
                }
                onClick={() =>
                  void save({
                    kind: "watch",
                    revision: data.revision,
                    roomId: id,
                    topic,
                  })
                }
              >
                Start 24-hour watch
              </Button>
              {data.rules
                .filter((r) => !r.cadence)
                .map((r) => (
                  <div key={r.id}>
                    <strong>
                      {targets.find((t) => t.id === r.roomId)?.name} · {r.topic}
                    </strong>
                    <p>
                      {r.status} · {r.remaining} checks left
                      {r.skipped &&
                        " · More was said than one check can read. Open the room for the rest."}
                    </p>
                    {r.match &&
                      link(studioRoomPath(r.roomId, r.match), "Latest match")}
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        void save({
                          kind: "stop",
                          revision: data.revision,
                          id: r.id,
                        })
                      }
                    >
                      Stop watch
                    </Button>
                  </div>
                ))}
            </>
          )}
          <small role="status">{notice}</small>
          <div className={css("", s.row)}>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                void plan.refetch();
                void rooms.refetch();
                void approvals.refetch();
                void projects.refetch();
              }}
            >
              Refresh
            </Button>
            <Button type="button" variant="secondary" onClick={close}>
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

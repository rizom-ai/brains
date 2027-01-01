/** @jsxImportSource react */
import { useState, type ReactElement } from "react";
import { Button, useAction } from "@brains/app-ui-react";
import { useQueryClient } from "@tanstack/react-query";
import { slugify, truncateSlug } from "@brains/utils/string-utils";
import type { ChatHistoryMessage } from "@brains/contracts/chat";
import {
  guideFromChat,
  memoryCandidates,
  memoryKinds,
  memoryRequest,
  type MemoryKind,
} from "./chat-takeaways";
import { chatLayout, chatClass } from "./studio-chat-layout.styles";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { saveEntity } from "./mutations";
import { studioKeys } from "./queries";
import { errorMessage } from "./studio-chat-errors";

export function Takeaways({
  messages,
  stage,
  stageBlocked,
  canCreateGuide,
}: {
  messages: ChatHistoryMessage[];
  stage: (prompt: string) => void;
  stageBlocked: boolean;
  canCreateGuide: boolean;
}): ReactElement | null {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<MemoryKind>("decision");
  const [open, setOpen] = useState(false);
  if (!messages.length) return null;
  const candidates = open ? memoryCandidates(messages) : [];
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={chatClass("", chatLayout.disclosure)}>
        {canCreateGuide ? "Memory & playbooks" : "Conversation memory"}
      </summary>
      <div className={chatClass("", chatLayout.details)}>
        <small>
          Review a quote or write your own. This prepares a request in chat, not
          a saved memory.
        </small>
        {candidates.length > 0 && (
          <div className={chatClass("", chatLayout.batchList)}>
            {candidates.map((item, i) => (
              <div
                className={chatClass("", chatLayout.impact)}
                key={`${item.source}-${i}`}
              >
                <small>
                  {item.role === "user" ? "You" : "Assistant"} ·{" "}
                  {memoryKinds[item.kind]}
                </small>
                <span className={chatClass("", chatLayout.paragraph)}>
                  {item.text}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setKind(item.kind);
                    setText(item.text);
                  }}
                >
                  Use quote
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className={chatClass("", chatLayout.actions)}>
          {(["decision", "action-item", "insight"] as const).map((key) => (
            <Button
              key={key}
              variant={key === kind ? "outline" : "ghost"}
              aria-pressed={key === kind}
              type="button"
              size="sm"
              onClick={() => setKind(key)}
            >
              {memoryKinds[key]}
            </Button>
          ))}
        </div>
        <textarea
          aria-label="Memory to review"
          rows={4}
          maxLength={4000}
          className={chatClass("", chatLayout.findField)}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          disabled={stageBlocked || !text.trim()}
          onClick={() => stage(memoryRequest(kind, text))}
        >
          Draft restricted memory request
        </Button>
        {stageBlocked && (
          <small>
            Finish the current action or resolve pending uploads before
            switching drafts.
          </small>
        )}
        {canCreateGuide && <Guide messages={messages} />}
      </div>
    </details>
  );
}

function Guide({ messages }: { messages: ChatHistoryMessage[] }): ReactElement {
  const [body, setBody] = useState<string>();
  const [title, setTitle] = useState("");
  /** Ends with the id of the saved playbook. */
  const saving = useAction();
  const api = useStudioApi();
  const cache = useQueryClient();
  const id = truncateSlug(slugify(title), 80);
  async function save(): Promise<void> {
    if (!id || !body?.trim() || saving.state.kind === "done") return;
    await saving.run(
      async () => {
        const result = await saveEntity(api, {
          kind: "create",
          entityType: "playbook",
          idPath: [id],
          frontmatter: {
            title: title.trim(),
            status: "draft",
            visibility: "restricted",
            audience: "admin",
          },
          body,
        });
        for (const queryKey of [
          studioKeys.entities("playbook"),
          studioKeys.workspaces(),
          studioKeys.syncStatus(),
        ])
          void cache.invalidateQueries({ queryKey });
        return { done: result.entityId };
      },
      {
        failed: (cause) =>
          errorMessage(
            cause,
            "Could not save this playbook. Your draft is still here.",
          ),
      },
    );
  }
  if (saving.state.kind === "done")
    return (
      <StudioStatus tone="good">
        Saved playbook/{saving.state.said} as a draft. Review and activate it in
        the Library before starting a run.
      </StudioStatus>
    );
  if (body === undefined)
    return (
      <Button
        type="button"
        variant="outline"
        disabled={!messages.some((m) => m.role === "user" && m.content.trim())}
        onClick={() => setBody(guideFromChat(messages))}
      >
        Turn this chat into a playbook
      </Button>
    );
  return (
    <div className={chatClass("", chatLayout.impact)}>
      <strong>New playbook · Admin draft</strong>
      <small>
        Based on your last eight requests, up to 600 characters each. Replace
        private details with reusable instructions. Saving won’t start a run.
      </small>
      <input
        aria-label="Playbook title"
        placeholder="Playbook title"
        maxLength={100}
        value={title}
        disabled={saving.running}
        className={chatClass("", chatLayout.findField)}
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        aria-label="Playbook steps"
        rows={10}
        disabled={saving.running}
        className={chatClass("", chatLayout.findField)}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      {id && <small>Restricted · playbook/{id}</small>}
      {saving.failure && (
        <StudioStatus tone="error">{saving.failure}</StudioStatus>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={!id || !body.trim() || saving.running}
        onClick={() => void save()}
      >
        {saving.running ? "Saving…" : "Save draft playbook"}
      </Button>
    </div>
  );
}

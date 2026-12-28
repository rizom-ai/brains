/** @jsxImportSource react */
import type { ReactElement } from "react";
import type { Progress } from "./project-home-model";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";

const labels = {
  blocked: "blocked",
  todo: "to do",
  doing: "doing",
  done: "done",
};
const colors = {
  blocked: "var(--console-accent)",
  todo: "var(--console-rule-strong)",
  doing: "var(--console-text)",
  done: "var(--console-ok)",
};
const order = ["todo", "doing", "blocked", "done"] as const;

/** How far the tasks of a project are, drawn and in words. */
export function Bar({ counts }: { counts: Progress }): ReactElement {
  const total = order.reduce((sum, key) => sum + counts[key].length, 0);
  if (!total) return <span className={css("", s.small)}>No tasks yet</span>;
  return (
    <div className={css("", s.stack)}>
      <svg
        className={css("", s.bar)}
        aria-hidden="true"
        viewBox={`0 0 ${total} 1`}
        preserveAspectRatio="none"
      >
        {order.map((key, i) => (
          <rect
            key={key}
            x={order
              .slice(0, i)
              .reduce((sum, part) => sum + counts[part].length, 0)}
            y={0}
            height={1}
            width={counts[key].length}
            fill={colors[key]}
          />
        ))}
      </svg>
      <span className={css("", s.small)}>
        {order
          .filter((key) => counts[key].length)
          .map(
            (key) =>
              `${counts[key].length} ${labels[key]}${key === "todo" && counts.take.length ? ` (${counts.take.length} to take)` : ""}`,
          )
          .join(" · ")}
      </span>
    </div>
  );
}

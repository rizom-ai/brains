/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { useAction } from "@brains/app-ui-react";
import type { ComponentProps, ReactElement } from "react";
import { BackgroundBrief } from "./background-brief";
import { Link, projectUrl, type Navigate } from "./project-links";
import { useRoomPlan } from "./use-room-plan";

/** What the brain checks for them alone. Nothing where it cannot keep it. */
export function Briefing({
  projects,
  navigate,
}: {
  projects: ComponentProps<typeof BackgroundBrief>["projects"];
  navigate: Navigate;
}): ReactElement | null {
  const { plan, save } = useRoomPlan();
  const keeping = useAction();
  if (!plan) return null;
  const failed = "Could not confirm this. Check before trying again.";
  return (
    <>
      <BackgroundBrief
        key={plan.monitoring?.id ?? "setup"}
        plan={plan}
        projects={projects}
        pending={keeping.running}
        save={(action) =>
          keeping.run(
            async () => ((await save(action)) ? undefined : { failed }),
            { failed },
          )
        }
        open={(project) => (
          <Link to={projectUrl(project.id)} navigate={navigate}>
            {project.name}
          </Link>
        )}
      />
      {keeping.failure && (
        <StudioStatus inline tone="error">
          {keeping.failure}
        </StudioStatus>
      )}
    </>
  );
}

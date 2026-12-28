/** @jsxImportSource react */
import { useState, type ComponentProps, type ReactElement } from "react";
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
  const [isWorking, setWorking] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  if (!plan) return null;
  return (
    <>
      <BackgroundBrief
        key={plan.monitoring?.id ?? "setup"}
        plan={plan}
        projects={projects}
        pending={isWorking}
        save={async (action) => {
          setWorking(true);
          const isKept = await save(action);
          setWorking(false);
          setFailed(!isKept);
          return isKept;
        }}
        open={(project) => (
          <Link to={projectUrl(project.id)} navigate={navigate}>
            {project.name}
          </Link>
        )}
      />
      <small role="status">
        {hasFailed && "Could not confirm this. Check before trying again."}
      </small>
    </>
  );
}

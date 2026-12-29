function row(
  entityType: string,
  id: string,
  title: string,
  fields: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id,
    entityType,
    frontmatter: { title, ...fields },
    updated: "2026-12-01T00:00:00Z",
  };
}
const projects = [
  row("project", "harbor", "Harbor tender", {
    grouping: "projects",
    value: "Harbor",
    goal: "The harbor town runs its own brain, starting with its reports.",
    phase: "active",
    carrier: ["user:usr_mira"],
    nextStep: "Hand in the plan for the closed tender",
  }),
  row("project", "reading", "Reading rooms", {
    grouping: "projects",
    value: "Reading",
    goal: "Three libraries run their own brain.",
    phase: "active",
    carrier: ["user:sam"],
    nextStep: "Agree the work dates with the libraries",
  }),
  row("project", "winter", "Winter program", {
    grouping: "projects",
    value: "Winter",
    goal: "Funding for the work the team wants to do this winter.",
    phase: "planned",
    carrierRequest: ["user:sam"],
    nextStep: "Confirm the shortlist",
  }),
];
const tasks = [
  "Open the tender account and send our questions",
  "Planning and budget for the plan",
  "Prepare the pitch",
  "Ask the harbor office for an export of last year’s reports",
  "Find someone who knows harbor traffic",
  "Write the approach",
  "Check draft with the team",
  "Read the fit and mark the open questions",
];
const cards = tasks.map((title, index) =>
  row("action-item", `task-${index}`, title, {
    status: index < 5 ? "open" : index === 5 ? "doing" : "done",
    ...(index >= 5 ? { assignedTo: ["user:sam"] } : {}),
  }),
);
const harbor = [
  ...cards,
  row("opportunity", "offer", "Harbor town: from reports to insight", {}),
  row("decision", "commit", "We go ahead with the tender.", {
    status: "active",
    visibility: "shared",
  }),
  row("decision", "wait", "Wait for the next round.", {
    status: "superseded",
    supersededBy: "commit",
  }),
  row("insight", "learn", "They may want to run the brain in-house.", {}),
  row("note", "approach", "Pitch and approach, draft 2", {}),
];
export function projectFixture(url: URL): Response | undefined {
  if (url.pathname === "/studio/api/members")
    return Response.json({
      members: [
        { id: "usr_mira", name: "Mira Reyes" },
        { id: "sam", name: "Sam Rivera" },
      ],
    });
  if (
    url.pathname === "/studio/api/hierarchy" &&
    url.searchParams.get("type") === "project"
  )
    return Response.json({ entities: projects, total: projects.length });
  if (
    url.pathname !== "/studio/api/groups/members" ||
    url.searchParams.get("grouping") !== "projects"
  )
    return undefined;
  const value = url.searchParams.get("value");
  const entities =
    value === "Harbor" ? harbor : value === "Reading" ? cards.slice(4) : [];
  return Response.json({ entities, total: entities.length });
}

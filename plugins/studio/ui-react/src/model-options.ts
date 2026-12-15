import type { ModelRole, ModelView } from "@brains/contracts/owner-models";

export type Task = ModelView["roles"][number];
export const labels: Record<ModelRole, string> = {
  model: "Conversation",
  embeddingModel: "Knowledge & search",
  imageModel: "Image generation",
  reasoningEffort: "Reasoning effort",
  answerModel: "Local writing",
  visionModel: "Local vision",
};
export const hints: Record<ModelRole, string> = {
  model: "Handles chat and decides when to use tools.",
  embeddingModel: "Finds related content by meaning.",
  imageModel: "Creates images from your prompts.",
  reasoningEffort:
    "Higher effort can take longer and cost more on supported models.",
  answerModel: "Writes replies and drafts for a local conversation model.",
  visionModel: "Describes images for a local model.",
};
export const providerOf = (id: string): string => id.split(":")[0] ?? "";
export function providerLabel(view: ModelView, id: string): string {
  if (id === "local") return "Local";
  return (
    view.providers.find((p) => p.id === id)?.label ??
    { openai: "OpenAI", anthropic: "Anthropic", google: "Google" }[id] ??
    id
  );
}
// Deployment choices can include arbitrary model tags. Only translate known
// names; always retain the verbatim identifier in the picker and review.
const names: Record<string, string> = {
  "openai:gpt-5.6-luna": "GPT-5.6 Luna",
  "openai:gpt-6-luna": "GPT-6 Luna",
  "openai:gpt-5.4-mini": "GPT-5.4 Mini",
  "anthropic:claude-haiku-4-5-20251001": "Claude Haiku 4.5",
  "google:gemini-2.5-flash": "Gemini 2.5 Flash",
  "openai:text-embedding-3-small": "Text Embedding 3 Small",
  "openai:text-embedding-3-large": "Text Embedding 3 Large",
  "openai:gpt-image-2": "GPT Image 2",
  "local:embeddinggemma-2:270m": "EmbeddingGemma 2 · 270M",
  "local:nomic-embed-text:v1.5": "Nomic Embed Text v1.5",
};
export function nameOf(id: string): string {
  if (!id) return "Not set";
  if (!id.includes(":")) return id.charAt(0).toUpperCase() + id.slice(1);
  return (
    names[id] ??
    id
      .slice(id.indexOf(":") + 1)
      .replace(/^qwen(\d+(?:\.\d+)?):(\d+)b$/i, "Qwen $1 · $2B")
  );
}
export function display(view: ModelView, role: ModelRole, id: string): string {
  if (!id) {
    switch (role) {
      case "reasoningEffort":
        return "Automatic";
      case "answerModel":
        return "Conversation model";
      case "visionModel":
        return "No separate model";
      default:
        return "Not configured";
    }
  }
  return role === "reasoningEffort"
    ? nameOf(id)
    : `${providerLabel(view, providerOf(id))} · ${nameOf(id)}`;
}
export function pendingTasks(view: ModelView): Task[] {
  return view.roles.filter(
    (task) => (view.choices[task.role] ?? task.fallback) !== task.running,
  );
}
export function exposure(view: ModelView, task: Task, id: string): string {
  if (task.role === "reasoningEffort" || !id) return hints[task.role];
  const data =
    task.role === "embeddingModel"
      ? "Indexed content and search queries"
      : task.role === "imageModel"
        ? "Prompts and source images"
        : task.role === "visionModel"
          ? "Images"
          : "Messages and relevant Brain content";
  const provider = providerOf(id);
  return provider === "local"
    ? `${data} go to your operator’s model server.`
    : `${data} go to ${providerLabel(view, provider)}. Cloud usage may incur charges.`;
}

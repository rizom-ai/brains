import {
  skipToken,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type { ChatClient, ChatJobStatus } from "@brains/contracts/chat";
import { studioPrincipalId } from "./ui-utils";

/** Attachment cards and both task views share status and pause state within this account. */
export function useChatJob(
  client: ChatClient,
  id: string | undefined,
  interval: number,
): {
  job: UseQueryResult<ChatJobStatus>;
  paused: boolean;
  toggle: () => void;
} {
  const cache = useQueryClient();
  const key = [
    "studio",
    "chat",
    "attachment-job",
    studioPrincipalId(),
    client.paths.jobStatus,
    id,
  ];
  const pauseKey = [...key, "paused"];
  const { data: paused = false } = useQuery<boolean>({
    queryKey: pauseKey,
    queryFn: skipToken,
    initialData: false,
  });
  const job = useQuery({
    queryKey: key,
    queryFn: id
      ? (): Promise<ChatJobStatus> => client.getJobStatus(id)
      : skipToken,
    enabled: Boolean(id) && !paused,
    retry: false,
    refetchInterval: (q) =>
      !paused &&
      !q.state.error &&
      ["pending", "processing"].includes(q.state.data?.status ?? "")
        ? interval
        : false,
  });
  return {
    job,
    paused,
    toggle: (): void => {
      cache.setQueryData(pauseKey, !paused);
    },
  };
}

import type { JobHandler } from "@brains/job-queue";
import { z } from "@brains/utils/zod";
import type { ReadTextJobData } from "../file-text-index";

const readTextJobDataSchema = z.object({
  contentHash: z.string().min(1, "Content hash is required"),
});

/** A reading of a file of 200 pages takes a while; well past it, it is stuck. */
const READ_TEXT_TIMEOUT_MS = 10 * 60 * 1000;

/** Runs a file reading: the entity service reads the file and indexes its entries. */
export class ReadTextJobHandler implements JobHandler<"read-text"> {
  public readonly executionTimeoutMs: number = READ_TEXT_TIMEOUT_MS;
  private readonly readFileText: (data: ReadTextJobData) => Promise<void>;

  public constructor(readFileText: (data: ReadTextJobData) => Promise<void>) {
    this.readFileText = readFileText;
  }

  public process(data: ReadTextJobData): Promise<void> {
    return this.readFileText(data);
  }

  public validateAndParse(data: unknown): ReadTextJobData | null {
    const parsed = readTextJobDataSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  }
}

import { studioSharedHref } from "@brains/contracts";
import type {
  PublishedDetail,
  PublishedRecord,
} from "../../src/published-library";
import type { ClearFromBrainsRequest } from "../../src/other-brains";
import type {
  RecordSharingRequest,
  RecordSharingPanel,
  SharedRecord,
  SharedDetail,
} from "../../src/record-sharing";
import type { SharedSearch, SharedHit } from "../../src/shared-search";
import type { SharedChatRequest, SharedChatView } from "../../src/shared-chat";
import type { StudioRequests } from "./api-request";

/** Records read outside the library: shared with a person or published, and who a record is shared with. */
export class StudioSharingApi {
  private readonly requests: StudioRequests;

  constructor(requests: StudioRequests) {
    this.requests = requests;
  }

  sharedWithMeHref(): string {
    return studioSharedHref(this.requests.basePath);
  }

  async manageRecordSharing(
    input: RecordSharingRequest,
  ): Promise<RecordSharingPanel> {
    return this.requests.sendJson(this.requests.path("record-sharing"), input);
  }

  /** Let an entry written from other brains' content go out again. */
  async clearFromBrains(input: ClearFromBrainsRequest): Promise<void> {
    await this.requests.sendJson<{ cleared: boolean }>(
      this.requests.path("clear-from-brains"),
      input,
    );
  }

  sharedFilePath(grantId: string, download = false): string {
    return this.requests.path(
      `shared-file?grant=${encodeURIComponent(grantId)}${download ? "&download=1" : ""}`,
    );
  }

  async sharedRecords(
    signal: AbortSignal,
  ): Promise<{ userId: string; records: SharedRecord[]; canChat?: boolean }> {
    return this.requests.requestJson(this.requests.path("shared-records"), {
      signal,
      cache: "no-store",
    });
  }

  async sharedChat(
    input: SharedChatRequest,
    signal: AbortSignal,
  ): Promise<SharedChatView | { userId: string; text: string }> {
    return this.requests.sendJson(this.requests.path("shared-chat"), input, {
      signal,
      cache: "no-store",
    });
  }

  async searchSharedRecords(
    input: SharedSearch,
    signal: AbortSignal,
  ): Promise<{ userId: string; records: SharedHit[] }> {
    return this.requests.sendJson(this.requests.path("shared-search"), input, {
      signal,
      cache: "no-store",
    });
  }

  publishedFilePath(entityType: string, id: string, download = false): string {
    const query = new URLSearchParams({ type: entityType, id });
    if (download) query.set("download", "1");
    return this.requests.path(`published-file?${query}`);
  }

  async publishedRecords(
    entityType: string,
    signal: AbortSignal,
  ): Promise<{ records: PublishedRecord[]; total?: number }> {
    const query = new URLSearchParams({ type: entityType });
    return this.requests.requestJson(
      this.requests.path(`published-records?${query}`),
      {
        signal,
      },
    );
  }

  async publishedRecord(
    entityType: string,
    id: string,
    signal: AbortSignal,
    section?: number,
  ): Promise<{ record: PublishedDetail }> {
    const query = new URLSearchParams({ type: entityType, id });
    if (section !== undefined) query.set("section", String(section));
    return this.requests.requestJson(
      this.requests.path(`published-records?${query}`),
      {
        signal,
      },
    );
  }

  async sharedRecord(
    grantId: string,
    signal: AbortSignal,
    section?: number,
  ): Promise<{ userId: string; record: SharedDetail }> {
    const query = new URLSearchParams({ grant: grantId });
    if (section !== undefined) query.set("section", String(section));
    return this.requests.requestJson(
      this.requests.path(`shared-records?${query}`),
      {
        signal,
        cache: "no-store",
      },
    );
  }
}

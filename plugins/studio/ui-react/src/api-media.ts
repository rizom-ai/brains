import type {
  DocumentDetails,
  DocumentLibraryEntry,
  ImageDetails,
  ImageLibraryEntry,
  SavedDetails,
  WritingImage,
} from "./api-types";
import type { StudioRequests } from "./api-request";

/** The brain's images and documents: their files, details and uploads. */
export class StudioMediaApi {
  private readonly requests: StudioRequests;

  constructor(requests: StudioRequests) {
    this.requests = requests;
  }

  /**
   * An image's bytes for preview, read through this scoped client; with a
   * width, the thumbnail the server makes at that width.
   */
  async fetchImagePreview(
    id: string,
    signal: AbortSignal,
    width?: number,
  ): Promise<Blob> {
    const response = await this.requests.request(
      this.requests.path(
        `images?id=${encodeURIComponent(id)}${width ? `&width=${width}` : ""}`,
      ),
      { signal },
    );
    return response.blob();
  }

  /** A page of the brain's images, newest first. */
  async fetchImageLibrary(page: {
    offset: number;
    limit: number;
    publicOnly?: boolean;
  }): Promise<{ total: number; images: ImageLibraryEntry[] }> {
    return this.requests.requestJson<{
      total: number;
      images: ImageLibraryEntry[];
    }>(
      this.requests.path(
        `image-library?offset=${page.offset}&limit=${page.limit}${page.publicOnly ? "&scope=public" : ""}`,
      ),
    );
  }

  /** An image's title and alt text, who wrote the alt text, and its version. */
  async fetchImageDetails(id: string): Promise<ImageDetails> {
    return this.requests.requestJson<ImageDetails>(
      this.requests.path(`image-details?id=${encodeURIComponent(id)}`),
    );
  }

  /** Save an image's title and alt text; the alt text becomes the owner's. */
  async saveImageDetails(input: {
    id: string;
    title: string;
    alt: string;
    /** The version that was opened; a save over a newer one is refused. */
    baseVersion: string;
    /** The audience acknowledged for a shared image. */
    audience?: string;
  }): Promise<SavedDetails> {
    return this.requests.sendJson<SavedDetails>(
      this.requests.path("image-details"),
      input,
      { method: "PUT" },
    );
  }

  /** A page of the brain's documents, newest first. */
  async fetchDocumentLibrary(page: {
    offset: number;
    limit: number;
  }): Promise<{ total: number; documents: DocumentLibraryEntry[] }> {
    return this.requests.requestJson<{
      total: number;
      documents: DocumentLibraryEntry[];
    }>(
      this.requests.path(
        `document-library?offset=${page.offset}&limit=${page.limit}`,
      ),
    );
  }

  /** A document's facts and version, what attaches it and its source. */
  async fetchDocumentDetails(id: string): Promise<DocumentDetails> {
    return this.requests.requestJson<DocumentDetails>(
      this.requests.path(`document-details?id=${encodeURIComponent(id)}`),
    );
  }

  /** Save a document's title; its file is left as stored. */
  async saveDocumentDetails(input: {
    id: string;
    title: string;
    description: string;
    /** The version that was opened; a save over a newer one is refused. */
    baseVersion: string;
    audience?: string;
  }): Promise<SavedDetails> {
    return this.requests.sendJson<SavedDetails>(
      this.requests.path("document-details"),
      input,
      { method: "PUT" },
    );
  }

  /** A document's file to show, read through this scoped client. */
  async fetchDocumentFile(id: string, signal: AbortSignal): Promise<Blob> {
    const response = await this.requests.request(
      this.requests.path(`document?id=${encodeURIComponent(id)}`),
      { signal },
    );
    return response.blob();
  }

  /** Where a document's file downloads from, under its own name. */
  documentDownloadPath(id: string): string {
    return this.requests.path(
      `document?id=${encodeURIComponent(id)}&download=1`,
    );
  }

  async uploadFile(
    file: File,
    visibility?: string,
    writing?: WritingImage,
  ): Promise<{ entityId: string; jobId?: string }> {
    const form = new FormData();
    form.set("file", file);
    if (visibility !== undefined) form.set("visibility", visibility);
    if (writing) {
      form.set("writingType", writing.entityType);
      form.set("principal", writing.principal);
      if (writing.id !== undefined) form.set("writingId", writing.id);
    }
    return this.requests.requestJson<{ entityId: string; jobId?: string }>(
      this.requests.path("upload"),
      {
        method: "POST",
        body: form,
      },
    );
  }
}

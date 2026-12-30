import { useMemo, useState } from "react";
import {
  failuresPutAway,
  uploadsSaid,
  uploadSettled,
  uploadStarted,
  type BodyImageUploads,
} from "./body-image-upload-machine";
import type { BodyImageUploadHost } from "./body-images";

/** Follows the images pasted or dropped in the writing until each is in it. */
export function useBodyImageUploads(): {
  said: string | null;
  putAway: () => void;
  follow: Pick<BodyImageUploadHost, "started" | "settled">;
} {
  const [uploads, setUploads] = useState<BodyImageUploads>({});
  const steps = useMemo(
    () => ({
      putAway: (): void => setUploads(failuresPutAway),
      follow: {
        started: (id: string, count: number): void =>
          setUploads((held) => uploadStarted(held, id, count)),
        settled: (id: string, failure: string | null): void =>
          setUploads((held) => uploadSettled(held, id, failure)),
      },
    }),
    [],
  );
  return { said: uploadsSaid(uploads), ...steps };
}

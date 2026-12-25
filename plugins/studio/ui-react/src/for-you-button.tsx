/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { lazy, Suspense, useState, type ReactElement } from "react";
import { studioPrincipalId } from "./ui-utils";
const Personal = lazy(() => import("./for-you"));
export function ForYouButton({ apiPath }: { apiPath: string }): ReactElement {
  const [open, set] = useState(false);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => set(true)}
      >
        For you
      </Button>
      {open && (
        <Suspense fallback={<span role="status">Loading briefing…</span>}>
          <Personal
            key={studioPrincipalId()}
            apiPath={apiPath}
            close={() => set(false)}
          />
        </Suspense>
      )}
    </>
  );
}

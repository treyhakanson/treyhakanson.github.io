import { Suspense, lazy, useCallback, useState } from "react";

// three.js is most of the page's JavaScript; keep it out of the first paint.
const FoxCanvas = lazy(() => import("./FoxCanvas"));

type Status = "loading" | "ready" | "failed";

/**
 * The fox's slot in the layout. Stays empty until the 3D head has drawn its
 * first frame, then pops it in. Shows the emoji only if WebGL is unavailable.
 */
export function FoxStage() {
  const [status, setStatus] = useState<Status>("loading");
  const onReady = useCallback(() => setStatus("ready"), []);
  const onError = useCallback(() => setStatus("failed"), []);

  return (
    <div className="FoxStage" data-status={status}>
      {status === "failed" && (
        <div className="FoxFallback" aria-hidden="true">
          🦊
        </div>
      )}
      {status !== "failed" && (
        <Suspense fallback={null}>
          <FoxCanvas onReady={onReady} onError={onError} />
        </Suspense>
      )}
    </div>
  );
}

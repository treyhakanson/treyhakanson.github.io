import { useEffect, useRef } from "react";
import { FoxScene } from "../fox/FoxScene";

interface Props {
  /** Called once the first frame is ready to show. */
  onReady(): void;
  /** Called when WebGL can't be started. */
  onError(): void;
}

/** The <canvas> and the three.js scene's lifetime. Loaded lazily. */
export default function FoxCanvas({ onReady, onError }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let scene: FoxScene;
    try {
      scene = new FoxScene(canvas);
    } catch {
      onError();
      return;
    }
    scene.start();
    // Handy in the console while developing: __fox.force("happy").
    if (import.meta.env.DEV) {
      (window as unknown as { __fox?: FoxScene }).__fox = scene;
    }
    onReady();
    return () => scene.dispose();
  }, [onReady, onError]);

  return <canvas ref={canvasRef} className="FoxCanvas" />;
}

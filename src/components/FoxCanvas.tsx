import { useEffect, useRef } from "react";
import { loadFox } from "../fox/buildFox";
import { FoxScene } from "../fox/FoxScene";
import { spawnHeart } from "../fox/petting";

interface Props {
  /** Called once the first frame is ready to show. */
  onReady(): void;
  /** Called when WebGL can't be started. */
  onError(): void;
}

/** The <canvas> and the three.js scene's lifetime. Loaded lazily. */
export default function FoxCanvas({ onReady, onError }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<FoxScene | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let scene: FoxScene | null = null;
    let cancelled = false;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    loadFox()
      .then((fox) => {
        if (cancelled) {
          fox.dispose();
          return;
        }
        // Throws without WebGL, which lands in the catch below.
        scene = new FoxScene(canvas, fox, {
          reducedMotion,
          onPet(point) {
            const stage = canvas.parentElement;
            if (stage && !reducedMotion) spawnHeart(stage, point);
          },
        });
        sceneRef.current = scene;
        scene.start();
        // Handy in the console while developing: __fox.force("happy").
        if (import.meta.env.DEV) {
          (window as unknown as { __fox?: FoxScene }).__fox = scene;
        }
        onReady();
      })
      .catch(() => {
        if (!cancelled) onError();
      });

    return () => {
      cancelled = true;
      sceneRef.current = null;
      scene?.dispose();
    };
  }, [onReady, onError]);

  return (
    <canvas
      ref={canvasRef}
      className="FoxCanvas"
      role="button"
      tabIndex={0}
      aria-label="Pet the fox"
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        sceneRef.current?.pet();
      }}
    />
  );
}

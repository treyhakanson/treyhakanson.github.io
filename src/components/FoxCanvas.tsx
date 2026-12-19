import { useEffect, useRef } from "react";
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

    let scene: FoxScene;
    try {
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      scene = new FoxScene(canvas, {
        reducedMotion,
        onPet(point) {
          const stage = canvas.parentElement;
          if (stage && !reducedMotion) spawnHeart(stage, point);
        },
      });
    } catch {
      onError();
      return;
    }
    sceneRef.current = scene;
    scene.start();
    // Handy in the console while developing: __fox.force("happy").
    if (import.meta.env.DEV) {
      (window as unknown as { __fox?: FoxScene }).__fox = scene;
    }
    onReady();
    return () => {
      sceneRef.current = null;
      scene.dispose();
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

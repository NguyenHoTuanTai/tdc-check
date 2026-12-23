import type { RefObject } from "react";

export function CanvasPreview({
  canvasRef,
  width,
  height,
  title,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  width: number;
  height: number;
  title: string;
}) {
  return (
    <section className="card honor-preview-card">
      <h2>{title}</h2>
      <div className="honor-canvas-wrap">
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          aria-label={title}
        />
      </div>
    </section>
  );
}

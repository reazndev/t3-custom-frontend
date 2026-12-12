import { useEffect, useRef } from "react";
import clouds from "~/assets/clouds.png";
import meadow from "~/assets/meadow.png";
import { observeResize } from "~/lib/observeResize";
import { useMediaQuery } from "~/hooks/useMediaQuery";

type Scene = "meadow" | "clouds";
type Panel = "left" | "right" | "panorama";
const cornerColumns = 80;
const panelColumns = { left: cornerColumns, right: cornerColumns, panorama: 320 };
const rows = 32;
const cellWidth = 5;
const cellHeight = 7;

function drawPanel(canvas: HTMLCanvasElement, image: HTMLImageElement, scene: Scene, panel: Panel) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const sample = document.createElement("canvas");
  const columns = panelColumns[panel];
  sample.width = columns;
  sample.height = rows;
  const source = sample.getContext("2d");
  if (!source) return () => {};
  const width = image.naturalWidth * 0.42;
  source.imageSmoothingQuality = "high";
  if (panel === "panorama") {
    // The source images have an empty center. Join the dense edges with a lower,
    // rolling silhouette so the center stays clear of the draft composer.
    source.fillRect(0, 0, columns, rows);
    const band = columns / 4;
    for (let x = 0; x < columns; x++) {
      const t = x / columns;
      const edge = Math.abs(2 * t - 1);
      const height = rows * (0.38 + 0.62 * edge ** 2 + 0.09 * Math.sin(t * 18));
      const offset = Math.abs(((x + band) % (2 * band)) - band) / band;
      const slice = width * (0.1 + 0.39 * offset);
      const blend = Math.min(1, Math.max(0, (t - 0.39) / 0.22));
      const strip = [0, width / band, image.naturalHeight, x, rows - height, 1, height] as const;
      source.globalAlpha = 1;
      if (blend < 1) source.drawImage(image, slice, ...strip);
      source.globalAlpha = blend;
      if (blend > 0) source.drawImage(image, image.naturalWidth - slice, ...strip);
    }
  } else {
    source.drawImage(
      image,
      panel === "right" ? image.naturalWidth - width : 0,
      0,
      width,
      image.naturalHeight,
      0,
      0,
      columns,
      rows,
    );
  }
  const pixels = source.getImageData(0, 0, columns, rows).data;
  const grass = scene === "meadow";
  const ramp = grass ? " .,://|!iI#" : " .,:;~+=*#%@";
  const marks: Array<{ x: number; y: number; light: number; glyph: string }> = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const value = pixels[(y * columns + x) * 4] ?? 0;
      if (value < 6) continue;
      const light = (value / 255) ** (grass ? 0.5 : 0.8);
      marks.push({ x, y, light, glyph: ramp[Math.ceil(light * (ramp.length - 1))] ?? "." });
    }
  }
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.font = "bold 8px monospace";
  ctx.textBaseline = "top";
  return (time: number) => {
    ctx.clearRect(0, 0, canvas.width / 2, canvas.height / 2);
    ctx.fillStyle = getComputedStyle(canvas).color;
    const phase = (time * Math.PI * 2) / (grass ? 18000 : 36000) + (panel === "right" ? 2 : 0);
    for (const { x, y, light, glyph } of marks) {
      const wave = Math.sin(phase + x * 0.09 + y * 0.04);
      const dx = grass
        ? (1 - y / rows) ** 2 * (12 * wave + 4 * Math.sin(phase * 2 + x * 0.2))
        : 10 * wave;
      const dy = grass ? 0 : 3 * Math.sin(phase * 2 + x * 0.07);
      ctx.globalAlpha = (0.25 + light * 0.75) * (0.9 + wave * 0.1);
      ctx.fillText(glyph, x * cellWidth + dx, y * cellHeight + dy);
    }
  };
}

const panoramaPanels: Panel[] = ["panorama"];
const cornerPanels: Panel[] = ["left", "right"];

export function EnvironmentArt({ scene, panorama }: { scene: Scene; panorama: boolean }) {
  const panels = panorama ? panoramaPanels : cornerPanels;
  const container = useRef<HTMLDivElement>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  useEffect(() => {
    const root = container.current;
    if (!root) return;
    const image = new Image();
    let timer: number | undefined;
    let visible = false;
    let draw: Array<(time: number) => void> = [];
    const update = () => {
      window.clearInterval(timer);
      if (!visible || document.hidden || !draw.length || root.clientHeight === 0) return;
      const paint = () => {
        const now = performance.now();
        for (const render of draw) render(now);
      };
      paint();
      if (!reduced) timer = window.setInterval(paint, 125);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      update();
    });
    observer.observe(root);
    // Zero-area elements can stay intersecting when a split pane takes the gutters away.
    const stopResize = observeResize(root, update);
    const canvases = Array.from(root.querySelectorAll("canvas"));
    for (const corner of canvases) {
      corner.getContext("2d")?.clearRect(0, 0, corner.width, corner.height);
    }
    image.onload = () => {
      draw = canvases.map((canvas, index) => drawPanel(canvas, image, scene, panels[index]!));
      update();
    };
    image.src = scene === "clouds" ? clouds : meadow;
    document.addEventListener("visibilitychange", update);
    return () => {
      image.onload = null;
      stopResize();
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      window.clearInterval(timer);
    };
  }, [scene, reduced, panels]);
  return (
    <div ref={container} data-environment-art={scene} aria-hidden="true">
      {panels.map((side) => (
        <canvas
          key={side}
          width={panelColumns[side] * cellWidth * 2}
          height={rows * cellHeight * 2}
        />
      ))}
    </div>
  );
}

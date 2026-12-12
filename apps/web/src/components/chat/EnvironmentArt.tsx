import { useEffect, useState } from "react";
import clouds from "~/assets/clouds.png";
import meadow from "~/assets/meadow.png";

type Scene = "meadow" | "clouds";
type Panel = "left" | "right" | "panorama";

/** Each scene image is already drawn in its scene's shape: a valley of grass or a bank of cloud. */
const sceneImages = { meadow, clouds };

/** Glyph cells, in CSS pixels. Small cells keep the etching's detail. */
const cellWidth = 4;
const cellHeight = 6;
/** Below this brightness a cell stays empty. Grass strokes are thin, so they average darker. */
const inkFloor = { meadow: 34, clouds: 70 };

/** Each corner shows that side's 40% of the image; the wide view shows all of it. */
const panelGrids = {
  left: { columns: 100, rows: 60, from: 0, share: 0.4 },
  right: { columns: 100, rows: 60, from: 0.6, share: 0.4 },
  panorama: { columns: 400, rows: 72, from: 0, share: 1 },
} as const;

/** The panel as glyphs, white with their brightness as alpha, for CSS to use as a mask. */
function renderPanel(image: HTMLImageElement, scene: Scene, panel: Panel): string | null {
  const { columns, rows, from, share } = panelGrids[panel];
  const sample = document.createElement("canvas");
  sample.width = columns;
  sample.height = rows;
  const source = sample.getContext("2d");
  if (!source) return null;
  source.imageSmoothingQuality = "high";
  const width = image.naturalWidth * share;
  source.drawImage(
    image,
    image.naturalWidth * from,
    0,
    width,
    image.naturalHeight,
    0,
    0,
    columns,
    rows,
  );
  const pixels = source.getImageData(0, 0, columns, rows).data;
  const grass = scene === "meadow";
  const floor = inkFloor[scene];
  const ramp = grass ? " .,://|!iI#" : " .,:;~+=*#%@";
  const canvas = document.createElement("canvas");
  canvas.width = columns * cellWidth * 2;
  canvas.height = rows * cellHeight * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.font = `bold ${cellHeight + 1}px monospace`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#fff";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const value = pixels[(y * columns + x) * 4] ?? 0;
      // The etchings are mostly mid-grey hatching; only their bright strokes become glyphs, so
      // the lines read instead of a solid block.
      if (value < floor) continue;
      const light = ((value - floor) / (255 - floor)) ** 1.15;
      ctx.globalAlpha = 0.25 + light * 0.75;
      ctx.fillText(
        ramp[Math.ceil(light * (ramp.length - 1))] ?? ".",
        x * cellWidth,
        y * cellHeight,
      );
    }
  }
  return canvas.toDataURL();
}

const panoramaPanels: Panel[] = ["panorama"];
const cornerPanels: Panel[] = ["left", "right"];

/**
 * The machine's scene as still ASCII art: drawn once, then shown as a mask over the text colour,
 * so a theme change recolours it without drawing again.
 */
export function EnvironmentArt({ scene, panorama }: { scene: Scene; panorama: boolean }) {
  const panels = panorama ? panoramaPanels : cornerPanels;
  const [masks, setMasks] = useState<ReadonlyArray<string | null>>([]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- renders the scene's image into glyph masks once it loads
  useEffect(() => {
    let current = true;
    const image = new Image();
    image.onload = () => {
      if (current) setMasks(panels.map((panel) => renderPanel(image, scene, panel)));
    };
    image.src = sceneImages[scene];
    return () => {
      current = false;
      setMasks([]);
    };
  }, [scene, panels]);
  return (
    <div data-environment-art={scene} data-panorama={panorama || undefined} aria-hidden="true">
      {panels.map((panel, index) => {
        const mask = masks[index];
        return (
          <div
            key={panel}
            data-environment-art-panel
            style={{
              aspectRatio: `${panelGrids[panel].columns * cellWidth} / ${panelGrids[panel].rows * cellHeight}`,
              ...(mask ? { "--art-mask": `url(${mask})` } : {}),
            }}
          />
        );
      })}
    </div>
  );
}

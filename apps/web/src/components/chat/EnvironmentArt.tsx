import { type CSSProperties, useEffect, useState } from "react";
import clouds from "~/assets/clouds.png";
import meadow from "~/assets/meadow.png";

type Scene = "meadow" | "clouds";
/** Each scene image is already drawn in its scene's shape: a valley of grass or a bank of cloud. */
const sceneImages = { meadow, clouds };

/** Glyph cells, in CSS pixels. Small cells keep the photo's detail. */
const cellWidth = 4;
const cellHeight = 6;
const columns = 400;
/** Below this brightness a cell stays empty, so shadow stays black and only lit shapes show. */
const inkFloor = { meadow: 34, clouds: 45 };
/** The art is squashed this much vertically, so it stays a low band along the bottom. */
const squash = 1.5;

/** The scene as glyphs, white with their brightness as alpha, for CSS to use as a mask. */
function renderScene(image: HTMLImageElement, scene: Scene): string | null {
  // Rows follow the image's own shape, squashed a little, so each photo keeps its proportions.
  const rows = Math.round(
    (columns * cellWidth * image.naturalHeight) / (image.naturalWidth * cellHeight * squash),
  );
  const sample = document.createElement("canvas");
  sample.width = columns;
  sample.height = rows;
  const source = sample.getContext("2d");
  if (!source) return null;
  source.imageSmoothingQuality = "high";
  source.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight, 0, 0, columns, rows);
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

/**
 * The machine's scene as still ASCII art along the bottom of the chat: drawn once, then shown as a
 * mask over the text colour, so a theme change recolours it without drawing again.
 */
export function EnvironmentArt({ scene, panorama }: { scene: Scene; panorama: boolean }) {
  const [mask, setMask] = useState<string | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- renders the scene's image into a glyph mask once it loads
  useEffect(() => {
    let current = true;
    const image = new Image();
    image.onload = () => {
      if (current) setMask(renderScene(image, scene));
    };
    image.src = sceneImages[scene];
    return () => {
      current = false;
      setMask(null);
    };
  }, [scene]);
  return (
    <div
      data-environment-art={scene}
      data-panorama={panorama || undefined}
      aria-hidden="true"
      style={mask ? ({ "--art-mask": `url(${mask})` } as CSSProperties) : undefined}
    />
  );
}

import { createElement, useId, type SVGProps } from "react";
import type { IconNode } from "lucide-react";

// Otus duotone rules applied to lucide geometry: back parts at 45%, and every front part
// knocks a 1.5-unit gap out of the back parts it crosses.
const STROKE = 2;
const GAP = 1.5;
const BACK_OPACITY = 0.45;

const draw = ([tag, attrs]: IconNode[number]) => createElement(tag, attrs);

export function duotoneIcon(node: IconNode, backIndices: readonly number[]) {
  const back = node.filter((_, index) => backIndices.includes(index));
  const front = node.filter((_, index) => !backIndices.includes(index));

  return function DuotoneIcon(props: SVGProps<SVGSVGElement>) {
    const maskId = `duotone${useId().replace(/[^\w-]/g, "")}`;
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        {...props}
      >
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          {/* oxlint-disable-next-line shadcn/no-raw-colors -- mask luminance: white keeps, black cuts */}
          <rect width="24" height="24" fill="white" stroke="none" />
          {/* oxlint-disable-next-line shadcn/no-raw-colors -- mask luminance: white keeps, black cuts */}
          <g color="black" strokeWidth={STROKE + 2 * GAP}>
            {front.map(draw)}
          </g>
        </mask>
        <g mask={`url(#${maskId})`} opacity={BACK_OPACITY}>
          {back.map(draw)}
        </g>
        {front.map(draw)}
      </svg>
    );
  };
}

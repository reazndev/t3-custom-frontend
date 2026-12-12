import { useState } from "react";

/**
 * The composer rests on one row (attach, prompt, controls, send) until the draft needs more room.
 * Once it expands it stays expanded until the draft is empty again: the expanded layout gives the
 * prompt more width, so the wrap that triggered it can disappear and would otherwise flip it back.
 */
export function useSingleLineComposer(input: {
  readonly needsRoom: boolean;
  readonly draftEmpty: boolean;
}): boolean {
  const [expanded, setExpanded] = useState(false);
  if (input.needsRoom && !expanded) setExpanded(true);
  if (!input.needsRoom && input.draftEmpty && expanded) setExpanded(false);
  return !input.needsRoom && !expanded;
}

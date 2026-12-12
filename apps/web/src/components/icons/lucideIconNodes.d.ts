// lucide-react ships no types for its per-icon modules; each exports its shape list.
declare module "lucide-react/dist/esm/icons/*.js" {
  import type { IconNode } from "lucide-react";
  export const __iconNode: IconNode;
}

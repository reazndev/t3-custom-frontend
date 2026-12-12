import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import { IssueTrackerKind, type EnvironmentId, type ProjectId } from "@t3tools/contracts";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect, useRef, useState } from "react";

import { inlineMarkdownUnitMarks } from "~/composer-rich-text";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useProject } from "~/state/entities";
import { IssueLinkPreviewFallback } from "../issue/IssueLinkPreview";
import { PullRequestLinkPreview } from "../pullRequest/PullRequestLinkPreview";

const references = new PluginKey<DecorationSet>("composer-github-references");
const { referenceAutolinks: autolinks, icon } = sourceControlClients.get("github");
const githubMask =
  icon &&
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.viewBox}">${icon.paths.map(({ d }) => `<path d="${d}"/>`).join("")}</svg>`,
  );

function decorate(doc: Node, url: string) {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.spec.code) return false;
    if (!node.text?.includes("#") || node.marks.some((mark) => mark.type.name === "code")) return;
    // While the caret is in a code span, the editor can expose its raw Markdown.
    const marks = node.text.includes("`") ? inlineMarkdownUnitMarks(node.text) : null;
    for (const link of autolinks?.(node.text, url) ?? []) {
      if (link.kind !== "reference" || !link.text.startsWith("#")) continue;
      if (marks?.[link.index]?.includes("code")) continue;
      const number = link.text.slice(1);
      if (!Number.isSafeInteger(Number(number))) continue;
      const from = pos + link.index;
      decorations.push(
        Decoration.inline(from, from + link.text.length, {
          class:
            "whitespace-nowrap rounded-sm bg-info/10 px-0.5 font-medium text-info hover:underline before:me-[0.2em] before:inline-block before:size-[1em] before:align-[-0.125em] before:bg-current before:[mask:var(--github-icon)_center/contain_no-repeat]",
          "data-github-number": number,
          "data-github-url": link.url,
        }),
      );
    }
  });
  return DecorationSet.create(doc, decorations);
}

export function ComposerGithubReferences({
  editor,
  environmentId,
  projectId,
}: {
  editor: Editor;
  environmentId: EnvironmentId;
  projectId: ProjectId;
}) {
  const identity = useProject(scopeProjectRef(environmentId, projectId))?.repositoryIdentity;
  const repository = sourceControlClients.repositorySelector(identity);
  const url =
    identity?.provider === "github" && repository
      ? (identity.webUrl ?? `https://github.com/${repository}`)
      : null;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const keepOpen = useStableCallback(() => window.clearTimeout(timer.current));
  const close = useStableCallback(() => {
    keepOpen();
    timer.current = window.setTimeout(() => setAnchor(null), 120);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- register decorations and hover handlers with the mounted ProseMirror editor
  useEffect(() => {
    if (!url) return;
    const reset = () => {
      keepOpen();
      setAnchor(null);
    };
    editor.registerPlugin(
      new Plugin({
        key: references,
        state: {
          init: (_, state) => decorate(state.doc, url),
          apply: (tr, previous) => (tr.docChanged ? decorate(tr.doc, url) : previous),
        },
        view: () => ({
          update(view, previous) {
            if (view.state.doc !== previous.doc) reset();
          },
        }),
        props: {
          attributes: { style: `--github-icon: url("data:image/svg+xml,${githubMask}")` },
          decorations: (state) => references.getState(state),
          handleDOMEvents: {
            pointerover: (_, event) => {
              const target = event.target;
              if (
                event.pointerType === "touch" ||
                !(target instanceof HTMLElement) ||
                !target.dataset.githubNumber
              )
                return false;
              reset();
              timer.current = window.setTimeout(() => setAnchor(target), 350);
              return false;
            },
            pointerout: (_, event) => {
              if (event.target instanceof HTMLElement && event.target.dataset.githubNumber) close();
              return false;
            },
          },
        },
      }),
    );
    return () => {
      keepOpen();
      if (!editor.isDestroyed) editor.unregisterPlugin(references);
    };
  }, [editor, url, close, keepOpen]);

  const key = anchor?.dataset.githubNumber;
  const originalUrl = anchor?.dataset.githubUrl;
  if (!url || !repository || !anchor || !key || !originalUrl) return null;
  return (
    <PullRequestLinkPreview
      key={key}
      hover={{ anchor, close, keepOpen }}
      originalUrl={originalUrl}
      target={{ environmentId, input: { projectId, repository, number: Number(key) } }}
      fallback={
        <IssueLinkPreviewFallback
          originalUrl={originalUrl}
          target={{
            environmentId,
            input: { projectId, tracker: IssueTrackerKind.make("github"), scope: repository, key },
          }}
        />
      }
    />
  );
}

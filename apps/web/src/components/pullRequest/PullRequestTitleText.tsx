const CONVENTIONAL_PREFIX = /^([a-z]+(?:\([^)]*\))?!?):\s+(.+)$/i;

/** A conventional-commit title with its type and scope muted, the way Linear shows them. */
export function PullRequestTitleText({ title }: { title: string }) {
  const match = CONVENTIONAL_PREFIX.exec(title);
  if (match === null) return <>{title}</>;
  return (
    <>
      <span className="text-muted-foreground">{match[1]}:</span> {match[2]}
    </>
  );
}

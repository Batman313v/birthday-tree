/** URLs in notes text: http(s):// or www. */
const URL_RE = /(https?:\/\/\S+|www\.\S+)/g;

/** A URL fragment as a clickable link. Sentence punctuation caught by the
 * greedy match (e.g. a trailing period) is left outside the link. */
function LinkPart({ part }: { part: string }) {
  const trail = part.match(/[.,;:!?)\]]+$/)?.[0] ?? "";
  const url = part.slice(0, part.length - trail.length);
  const href = url.startsWith("http") ? url : `https://${url}`;
  return (
    <>
      <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline underline-offset-2">
        {url}
      </a>
      {trail}
    </>
  );
}

/**
 * Render freeform notes as plain text with URLs turned into clickable links.
 * Only plain http(s):// and www. URLs are linked; no HTML is ever injected.
 */
export function NotesText({ text, className = "" }: { text: string; className?: string }) {
  const lines = text.split("\n");
  return (
    <p className={`whitespace-pre-wrap ${className}`}>
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {line
            .split(URL_RE)
            .filter(Boolean)
            .map((part, j) =>
              /^(https?:\/\/|www\.)/i.test(part) ? (
                <LinkPart key={j} part={part} />
              ) : (
                <span key={j}>{part}</span>
              ),
            )}
        </span>
      ))}
    </p>
  );
}

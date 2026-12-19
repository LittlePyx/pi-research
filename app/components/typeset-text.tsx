import { renderMathText } from "../../lib/math-text";
import { hasPublicationMath, publicationText } from "../../lib/publication-text";

export { plainMathText } from "../../lib/math-text";

/** Only KaTeX-generated markup enters innerHTML; ordinary text remains React-escaped. */
export function MathText({ children, inline = false }: { children: string | null | undefined; inline?: boolean }) {
  if (!children) return null;
  const text = hasPublicationMath(children) ? publicationText(children) : children;
  return <>{renderMathText(text, { inline }).map((part, index) => part.html
    ? <span key={index} className={part.display ? "pi-math pi-math-display" : "pi-math"} dangerouslySetInnerHTML={{ __html: part.html }} />
    : part.source)}</>;
}

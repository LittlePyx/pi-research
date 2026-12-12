const namedEntities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", minus: "−", copy: "©" };

export function decodePublicationEntities(value: string) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (token, name: string) => {
    if (!name.startsWith("#")) return namedEntities[name.toLowerCase()] ?? token;
    const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : token;
  });
}

function sourceFormula(value: string, display = false) {
  const tex = decodePublicationEntities(value.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")).trim();
  if (!tex) return "";
  if (/^(?:\$\$[\s\S]*\$\$|\$[^$]*\$|\\\([\s\S]*\\\)|\\\[[\s\S]*\\\])$/.test(tex)) return tex;
  return display ? `\\[${tex}\\]` : `\\(${tex}\\)`;
}

const mathMarkup = /<(?:[\w-]+:)?math\b|<tex-math\b|<script\b[^>]*\btype=["']math\/tex\b/i;

/** Read the source representation of each formula once, before flattening publisher markup. */
export function publicationText(value: string) {
  const formulas: string[] = [];
  // Reserve a delimiter that cannot be introduced by decoded publisher entities.
  const delimiter = "\0";
  const hold = (formula: string) => {
    if (!formula) return "";
    return delimiter + (formulas.push(formula) - 1) + delimiter;
  };
  const withMath = value.replaceAll(delimiter, " ")
    .replace(/<alternatives\b[^>]*>([\s\S]*?)<\/alternatives>/gi, (all, body: string) => {
      const tex = body.match(/<tex-math\b[^>]*>([\s\S]*?)<\/tex-math>/i)?.[1];
      return tex ? hold(sourceFormula(tex)) : all;
    })
    .replace(/<(?:[\w-]+:)?math\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?math>/gi, (_all, attrs: string, body: string) => {
      const tex = body.match(/<(?:[\w-]+:)?annotation\b[^>]*\bencoding=["'](?:application\/x-tex|tex|latex)["'][^>]*>([\s\S]*?)<\/(?:[\w-]+:)?annotation>/i)?.[1]?.trim()
        || attrs.match(/\balttext\s*=\s*(["'])([\s\S]*?)\1/i)?.[2];
      if (tex) return hold(sourceFormula(tex, /\bdisplay=["']block["']/i.test(attrs)));
      return hold(decodePublicationEntities(body.replace(/<(?:[\w-]+:)?annotation(?:-xml)?\b[^>]*>[\s\S]*?<\/(?:[\w-]+:)?annotation(?:-xml)?>/gi, "").replace(/<[^>]*>/g, "")));
    })
    .replace(/<tex-math\b[^>]*>([\s\S]*?)<\/tex-math>/gi, (_all, tex: string) => hold(sourceFormula(tex)))
    .replace(/<script\b[^>]*\btype=(["'])math\/tex([^"']*)\1[^>]*>([\s\S]*?)<\/script>/gi,
      (_all, _quote, mode: string, tex: string) => hold(sourceFormula(tex, /mode\s*=\s*display/i.test(mode))))
    .replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$[^\r\n$]+\$/g,
      formula => /<\/?[a-z][\w:-]*(?=\s|>)/i.test(formula) ? formula : hold(decodePublicationEntities(formula)));
  return decodePublicationEntities(withMath.replace(/<\/?(?:p|div|li|list|tr|td|sec|br|title)\b[^>]*>/gi, " ").replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ").trim().split(delimiter)
    .map((part, position) => position % 2 ? formulas[Number(part)] ?? "" : part).join("");
}

export function hasPublicationMath(value: string) {
  return mathMarkup.test(value);
}

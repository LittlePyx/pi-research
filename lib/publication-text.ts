import { missingFormula, presentationMath } from "./publication-math.ts";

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

const mathMarkup = /<(?:[\w.-]+:)?(?:math|tex-math|inline-formula|disp-formula)(?=[\s/>])|<script\b[^>]*\btype=["']math\/tex\b/i;
const texNode = /<((?:[\w.-]+:)?tex-math)(?=[\s/>])[^>]*?(?:\/>|>([\s\S]*?)<\/\1\s*>)/gi;
const mathNode = /<((?:[\w.-]+:)?math)(?=[\s/>])((?:[^<>"']|"[^"<]*"|'[^'<]*')*?)(?:\/>|>([\s\S]*?)<\/\1\s*>)/i;
const container = /<((?:[\w.-]+:)?(inline-formula|disp-formula|alternatives))(?=[\s/>])[^>]*?(?:\/>|>([\s\S]*?)<\/\1\s*>)/gi;

function mathSource(attrs:string, body="", display=false) {
  const block=display||/\bdisplay\s*=\s*["']block["']/i.test(attrs);
  const annotation=body.match(/<((?:[\w.-]+:)?annotation)\b[^>]*\bencoding\s*=\s*["'](?:application\/x-tex|tex|latex)["'][^>]*>([\s\S]*?)<\/\1\s*>/i)?.[2];
  const tex=sourceFormula(annotation||"",block);
  if(tex)return tex;
  const alt=attrs.match(/\balttext\s*=\s*(["'])([\s\S]*?)\1/i)?.[2]?.trim();
  // alttext can be a spoken label. Prefer the tree over a description.
  if(alt && /[\\_^$=<>]|&(?:lt|gt);/.test(alt))return sourceFormula(alt,block);
  const tree=body.replace(/<((?:[\w.-]+:)?annotation(?:-xml)?)(?=[\s/>])[^>]*?(?:\/>|>[\s\S]*?<\/\1\s*>)/gi,"");
  const parsed=presentationMath(tree,decodePublicationEntities);
  if(parsed)return block?"\\["+parsed+"\\]":"\\("+parsed+"\\)";
  if(alt&&/^(?:\p{L}|\d+(?:\.\d+)?)$/u.test(alt))return sourceFormula(alt,block);
  return missingFormula;
}

function formulaSource(all:string,kind:string,body="") {
  const display=kind.toLowerCase()==="disp-formula";
  let chosen="";
  for(const match of body.matchAll(texNode)){
    const tex=sourceFormula(match[2]||"",display);
    if(!tex)continue;
    if(chosen&&chosen!==tex)return missingFormula;
    chosen=tex;
  }
  if(chosen){
    // Some JATS inline containers use display delimiters even for one
    // variable inside a sentence. The container determines its placement.
    if(kind.toLowerCase()==="inline-formula"&&/^\$\$[^$]+\$\$/.test(chosen))
      return "\\("+chosen.slice(2,-2)+"\\)";
    return chosen;
  }
  const math=body.match(mathNode);
  if(math && mathMarkup.test(body.slice((math.index||0)+math[0].length).replace(texNode,"")))return missingFormula;
  if(math)return mathSource(math[2],math[3],display);
  if(mathMarkup.test(body))return missingFormula;
  if(kind.toLowerCase()==="alternatives"||flattenTags(body).trim())return all;
  return missingFormula;
}

// A less-than sign may introduce a bound, and a later greater-than sign
// another bound. Consume complete publisher tags with real attributes only.
// Keep bare single variables such as <x> outside markup as mathematical text.
const tag = /<\/?([a-z][\w:.-]*)(?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'|[^\s"'=<>]+))*\s*\/?>/gi;
const block = /^(?:(?:[\w.-]+):)?(?:p|div|li|list|tr|td|sec|br|title|abstract|para|section|h[1-6])$/i;

function flattenTags(input: string) {
  return input.replace(tag, (full, name: string) =>
    block.test(name) ? " " : name.length===1 && !/^[abiusq]$/i.test(name) ? full : "");
}

// Inline scripts and bibliographic references carry different meanings.
// Normalize before stripping tags so "10⁻⁴" and "dataset [4]" cannot read
// as "10−4" or "dataset4". Leave TeX and MathML placeholders intact.
const scriptChars = "0123456789+-−=()";
function inlineScripts(input: string) {
  if (!/<(?:[\w.-]+:)?su[pb]\b/i.test(input)) return input;
  return input.replace(/<((?:[\w.-]+:)?(sup|sub))\b[^>]*>([\s\S]{1,4096}?)<\/\1\s*>/gi,
    (_full, _name, kind: string, raw: string, offset: number) => {
      const value = decodePublicationEntities(flattenTags(raw)).replace(/\s+/g, " ").trim();
      if (!value) return "";
      if (/<(?:[\w.-]+:)?xref\b[^>]*\bref-type\s*=\s*["'](?:bibr|fn|table-fn)["']|<a\b[^>]*\bhref\s*=\s*["']#/i.test(raw)) {
        return " " + (/^[([]/.test(value) ? value : "[" + value + "]");
      }
      if (value.includes("\0")) return raw;
      const sup = kind.toLowerCase()==="sup";
      if (sup && /^\d$/.test(input[offset-1] || "") && /^(?:st|nd|rd|th)$/i.test(value)) return value;
      const number=sup ? value.replace(/^–(?=\d+$)/u,"−") : value;
      if (/^[0-9+−=()-]+$/.test(number)) {
        const alphabet = sup ? "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾" : "₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎";
        const space=sup && /^[a-z]{2}/i.test(input.slice(offset+_full.length,offset+_full.length+2)) ? " " : "";
        return Array.from(number, c => alphabet[scriptChars.indexOf(c)]).join("")+space;
      }
      return (sup ? "^" : "_") + (/^[\p{L}\d]$/u.test(value) ? value : "{" + value + "}");
    });
}

// A few deposits wrap an entire escaped paragraph inside a JATS paragraph.
// Strip only this envelope and balanced, attribute-free spans. Keep literal
// examples, unknown elements and math intact; never parse decoded HTML.
function depositedParagraph(text:string) {
  const match=/^<(div|p)>([\s\S]*)<\/\1>$/iu.exec(text);
  if (!match) return text;
  const inside=match[2].replace(/<span>([^<>]*)<\/span>/giu,"$1");
  return /<\/?[a-z][^<>]*>/iu.test(inside) ? text : inside.trim();
}

/** Read the source representation of each formula once, before flattening publisher markup. */
export function publicationText(value: string) {
  if (!/[<&\0]/.test(value)) return value.replace(/\s+/g, " ").trim();
  const formulas: string[] = [];
  // Reserve a delimiter that cannot be introduced by decoded publisher entities.
  const delimiter = "\0";
  const hold = (formula: string) => {
    if (!formula) return "";
    return delimiter + (formulas.push(formula) - 1) + delimiter;
  };
  const withMath = value.replaceAll(delimiter, " ")
    .replace(/^\s*<((?:[\w.-]+:)?title)\b[^>]*>\s*(?:abstract|摘要)\s*<\/\1\s*>\s*(?=<(?:[\w.-]+:)?(?:p|sec)\b)/i, "")
    .replace(/([a-z]{2})(?=<(?:[\w.-]+:)?(?:inline-formula\b|(?:italic|i)>\s*\p{L}\s*<\/(?:[\w.-]+:)?(?:italic|i)>\s*<(?:[\w.-]+:)?sub>))/giu,"$1 ")
    .replace(container, (all,_tag,kind:string,body?:string) => {
      const source=formulaSource(all,kind,body);
      return source===all?all:hold(source);
    })
    .replace(/<((?:[\w.-]+:)?(?:italic|i))>\s*(\p{L})\s*<\/\1>\s*<((?:[\w.-]+:)?sub)>\s*(?:<((?:[\w.-]+:)?(?:italic|i))>\s*(\p{L}{1,12})\s*<\/\4>|(\p{L}{1,12}))\s*<\/\3>/giu,
      (_all,_italic,base:string,_sub,_style,italic:string,plain:string) => {
        const index=italic || (plain.length===1?plain:"\\mathrm{"+plain+"}");
        return hold("\\("+base+"_{"+index+"}\\)");
      })
    .replace(new RegExp(mathNode,"gi"),(_all,_tag,attrs:string,body?:string)=>hold(mathSource(attrs,body)))
    .replace(texNode, (_all,_tag,tex?:string)=>hold(sourceFormula(tex||"")||missingFormula))
    .replace(/<script\b[^>]*\btype=(["'])math\/tex([^"']*)\1[^>]*>([\s\S]*?)<\/script>/gi,
      (_all, _quote, mode: string, tex: string) => hold(sourceFormula(tex, /mode\s*=\s*display/i.test(mode))))
    .replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$[^\r\n$]+\$/g,
      formula => /<\/?[a-z][\w:-]*(?=\s|>)/i.test(formula) && flattenTags(formula) !== formula ? formula : hold(decodePublicationEntities(formula)));
  const plain=decodePublicationEntities(flattenTags(inlineScripts(withMath)))
    .replace(/&nbsp;/gi," ")
    // Some JATS values have a second escape layer. Resolve only a
    // numeric relation, after markup handling. Never expand nested tags.
    .replace(/([\p{L}\p{N})])(\s*)&(gt|lt);(?=\s*[-+−]?\d)/gu,
      (_all,term,space,relation)=>term+space+(relation==="gt"?">":"<"))
    .replace(/\s+/g, " ").trim();
  const clean=/^\s*<jats:p>\s*&lt;(div|p)&gt;[\s\S]*&lt;\/\1&gt;\s*<\/jats:p>\s*$/iu.test(value)
    ? depositedParagraph(plain) : plain;
  return clean.split(delimiter)
    .map((part, position) => position % 2 ? formulas[Number(part)] ?? "" : part).join("");
}

export function hasPublicationMath(value: string) {
  return mathMarkup.test(value);
}

import { missingFormula } from "./publication-math.ts";

// A registry may stop at an unescaped less-than sign inside inline TeX.
// Require a dangling math term and evidence of math syntax. A missing full
// stop, a currency amount, or balanced TeX by itself is not a truncation.
function endsInOpenFormula(value: string) {
  const text = value.trimEnd();
  const start = text.lastIndexOf("$");
  if (start < 0 || start >= text.length - 1 || text.length - start > 65) return false;
  const parts = text.replace(/\\\$/g, "").split("$");
  if (parts.length % 2 || parts.length < 2) return false;
  const tail = parts.at(-1)!.trim();
  const math = tail.replace(/\\[a-zA-Z]+/g, "∗");
  if (!/^[\p{L}\p{N}∗_+^≤≥=(){}.,\s/−-]+$/u.test(math) ||
      !/[\p{L}\p{N}∗})]$/u.test(math) || /\p{L}{3}/u.test(math)) return false;
  if (/^\d+(?:[.,]\d+)*$/u.test(tail)) {
    const context = parts.at(-2)!.slice(-80);
    if (/(?:\b(?:US|CA|AU|HK|NZ|USD|from|to|about|around|under|over)|[£€¥])\s*$/iu.test(context) ||
        /\b(?:price[sd]?|costs?|fees?|pay|paid|worth|dollars?|budget|revenue|salary|savings?|income|profit|amount|spend|spent)\b/iu.test(context)) return false;
  }
  if (/\\[a-zA-Z]+|[_^≤≥]/u.test(tail)) return true;
  // Ignore pairs such as "$50 or $80". Demand an earlier delimited
  // variable, equation, exponent or TeX command before a bare final term.
  return parts.some((part, i) => i % 2 === 1 && i < parts.length - 1 && part.length <= 200 &&
    (/^\p{L}\p{N}?$/u.test(part.trim()) || /\\[a-zA-Z]+|[_^=≤≥]/u.test(part)));
}

export function hasMissingFormula(value: string) {
  return value.includes(missingFormula);
}

// Index feeds sometimes include only a prose preview. A long preview can
// otherwise pass every length check even when the omitted text qualifies
// the result. Look only at the end, never at an ellipsis inside the paper.
function endsInOmission(text: string) {
  const tail = text.slice(-200).trimEnd();
  if (/[[(（【]\s*(?:partial abstract|(?:abstract\s+)?truncated(?:\s+at\s+[\d,]+\s+(?:words?|characters?))?|摘要(?:已|被)?截断)\s*[)\]）】][.。]?$/iu.test(tail)) return true;
  if (/(?:^|[.!?]\s+)abstract truncated at [\d,]+ (?:words?|characters?)\.?$/i.test(tail)) return true;

  const ending = /(?:\.{3,}|…+|&(?:hellip|#8230|#x2026);)\s*(?:[\])）】]\s*)?(?:(?:read|show|view)\s+more|查看更多|展开(?:全文)?)?$/iu.exec(tail);
  if (!ending) return false;
  if (!/^(?:\.{3,}|…+|&(?:hellip|#8230|#x2026);)$/i.test(ending[0])) return true;
  // An open-ended mathematical list, e.g. n = 1, 2, ..., is not a
  // clipped paragraph. Preserve ordinary decimal points and TeX as well.
  return !/\b(?:\d+|[a-z](?:_\d+)?)\s*,\s*(?:\d+|[a-z](?:_\d+)?)\s*,\s*$/iu.test(tail.slice(0,ending.index));
}

// Legacy discovery stored a 2,200-character prefix. Detect that boundary,
// rather than treating every abstract without a full stop as incomplete.
export function isPossiblyTruncatedAbstract(value: string) {
  const text = value.trim();
  return hasMissingFormula(text) || value.length === 2200 || text.length === 2200 || value.length === 12000 || text.length === 12000 || endsInOpenFormula(text) || endsInOmission(text);
}

export function needsAbstractRecovery(value: string) {
  return value.trim().length < 400 || isPossiblyTruncatedAbstract(value) || isAbstractPlaceholder(value);
}

/** An editorial invitation can fill the entire abstract field in a registry.
 * Require both a heading and a solicitation. Papers studying editorial policy
 * can legitimately discuss calls for papers in the body of their abstract.
 */
function solicitsContributions(value: string) {
  const lead = value.trimStart().slice(0, 480).replace(/^abstract\s*[:：]\s*/i, "");
  if (/^(?:征稿启事|征文通知|征集稿件)[\s:：！!。]/u.test(lead)) {
    return /欢迎.{0,50}(?:投稿|来稿)|(?:截稿日期|投稿截止)\s*[:：]|诚邀.{0,40}投稿/u.test(lead);
  }
  if (!/^(?:call|request)\s+for\s+(?:columns?|contributions?|papers?|submissions?|manuscripts?)\b/i.test(lead)) return false;
  const invitation = /\b(?:(?:I|we)\s+(?:cordially\s+)?invite|(?:authors?|readers?|contributors?)\s+are\s+invited)\b[^.?!]{0,230}\b(?:to\s+(?:contact|submit|write|contribute|send)|submissions?|manuscripts?|papers?)\b/i;
  const instructions = /\b(?:submit\s+(?:your|a)\s+(?:manuscript|paper|column)\b|submission\s+deadline\s*[:–—-])/i;
  return invitation.test(lead) || instructions.test(lead);
}

export function isAbstractPlaceholder(value: string) {
  if (solicitsContributions(value)) return true;
  // An issue highlight may be indexed in place of the author abstract.
  // Require the issue page and its accompanying editorial cross-reference.
  if (/\bet al\.\s*\(p\.\s*\d+\s*;\s*see (?:also )?the Perspective by [^()]{1,100}\)/iu.test(value)) return true;
  return /(?:^|[.!?]\s+)(?:(?:the|original|paper['’]s)\s+)?abstract\s+(?:(?:is|was)\s+)?(?:missing|unavailable|not\s+(?:available|provided|found))\b/i.test(value)
    || /(?:^|[。！？；]\s*)(?:原始|论文)?摘要(?:缺失|未提供|尚未获取|暂未获取|暂不可用)/.test(value);
}

export const ABSTRACT_SCOPE_RULE = "Read the entire supplied abstract, including its closing scope statements. Audit limitations and absence claims too: 'not covered', 'not stated', or 'unknown whether covered' must not contradict a setting explicitly named anywhere in the abstract. Distinguish a named setting from unprovided theorem assumptions; acknowledge the named setting and qualify only the missing details. Never infer absence from a shortened excerpt.";
export const MEASUREMENT_DRAFT_RULE = "When the abstract explicitly reports a result but its typeset numbers or units are missing or corrupted, describe the supported result qualitatively. Quote a numerical value or uncertainty only when its meaning and unit are legible in the provided evidence. Keep factual claims in the reading rationale just as tightly grounded; describe potential uses as suggestions.";

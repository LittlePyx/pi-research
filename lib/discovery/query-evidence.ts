import { isAbstractPlaceholder, isPossiblyTruncatedAbstract } from "../abstract-integrity.ts";
import { reviewableAbstract } from "./abstract-audit.ts";
import { positiveResearchScope } from "./scope-language.ts";

// Measure overlap across the specific concepts in one planned search. Index scores alone
// cannot compare a preprint from a scoreless feed with a ranked catalogue result.
function words(text: string) {
  return [...new Set((text.toLowerCase().match(/[a-z][a-z0-9]*/g) || [])
    .filter(word => word.length > 2 && !common.has(word))
    .map(word => word.replace(/ies$/, "y").replace(/sses$/, "ss").replace(/(?<!s)s$/, "").replace(/ing$/, "")))];
}

const common = new Set("and are for from the with using based ground via new study research methods recent paper latest".split(" "));

export function queryEvidenceScorer(queries: string[]) {
  const groups = queries.map(words).filter(group => group.length >= 2);
  return (text: string) => {
    const evidence = new Set(words(text));
    return Math.max(0, ...groups.map(group => group.filter(term => evidence.has(term)).length / group.length));
  };
}

export function shortlistByQueryEvidence<T extends { title: string; abstractText: string }>(candidates: T[], queries: string[], limit: number) {
  if (limit <= 0) return [];
  const score = queryEvidenceScorer(queries);
  return candidates.filter(candidate => reviewableAbstract(candidate.abstractText)).map(candidate => ({
    candidate, coverage: score(candidate.title + " " + candidate.abstractText),
  })).filter(hit => hit.coverage >= 0.5).sort((a, b) => b.coverage - a.coverage)
    .slice(0, limit).map(hit => hit.candidate);
}

// Use the paper's own completed findings for priority. These scores schedule review only.
export function firstArrivalPriority(scope: string, queries: string[]) {
  const positiveScope = positiveResearchScope(scope);
  const coverage = queryEvidenceScorer(queries);
  const focusTerms = words(positiveScope);
  const abbreviations = [...new Set(positiveScope.match(/\b[A-Z][A-Z0-9]{1,7}\b/g) || [])];
  const anchors = [...new Set([...focusTerms, ...abbreviations.map(term => term.toLowerCase())])];
  const focus = (text: string) => {
    const terms = new Set([...words(text), ...(text.toLowerCase().match(/\b[a-z]{2}\b/g) || [])]);
    return anchors.length ? anchors.filter(term => terms.has(term)).length / anchors.length : 0;
  };
  return (candidate: {title: string; abstractText: string}) => {
    if (isPossiblyTruncatedAbstract(candidate.abstractText) || isAbstractPlaceholder(candidate.abstractText))
      return {direct:false, score:0, evidence:""};
    const article = candidate.title + " " + candidate.abstractText;
    const usedAcronyms = new Set((article.match(/\b[A-Za-z][A-Za-z0-9]{1,7}\b/g) || []).map(term => term.toLowerCase()));
    const sections = candidate.abstractText.split(/(?<=[.!?。；;])\s+(?=[A-Z(])|[。；]/);
    const concrete = sections.filter(sentence =>
      !/\b(?:future|could|can be used|aim to|plan to|potential to|candidates? for|needed to|did not measure|did not use|did not observe|were not measured)\b/i.test(sentence) &&
      /\b(?:measur(?:e|ed)|quantif(?:y|ied)|estim(?:ate|ated)|determin(?:e|ed)|confirm(?:ed)?|prov(?:e|ed)|demonstrat(?:e|ed)|establish(?:ed)?|deriv(?:e|ed)|observ(?:e|ed)|obtain(?:ed)?|show(?:ed)?|found|find|yield(?:ed)?|achiev(?:e|ed)|reveal(?:ed)?|detect(?:ed)?|report(?:ed)?|reduc(?:e|ed)|increas(?:e|ed)|decreas(?:e|ed))\b|\d\s*(?:±|%|\^\s*[+-])|(?:测得|证实|证明|验证了|观察到|结果表明)/i.test(sentence)
    );
    const findings = concrete.join(" ");
    const support = coverage(findings);
    const overall = coverage(article);
    const best = concrete.map(sentence => ({sentence, coverage:coverage(sentence)}))
      .sort((a, b) => b.coverage - a.coverage)[0];
    const bestStatement = best?.coverage || 0;
    const specificity = focus(findings);
    return {
      direct: concrete.length > 0 && overall >= 0.5 && support >= 0.55 &&
        (!abbreviations.length || abbreviations.some(term => usedAcronyms.has(term.toLowerCase()))),
      score: 4 * support + 2 * bestStatement + specificity + overall,
      evidence: best?.sentence || "",
    };
  };
}

export function createFirstArrivalQueue<T>(
  key: (item: T) => string,
  review: (item: T) => Promise<"next" | "stop">,
  limit: number,
) {
  const pending = new Map<string, {item: T; priority: number}>();
  const selected = new Map<string, T>();
  let active = false;
  let stopped = false;
  let task: Promise<PromiseSettledResult<void>> | undefined;
  async function drain() {
    try {
      while (!stopped && selected.size < limit && pending.size) {
        const [id, next] = [...pending].sort((a, b) => b[1].priority - a[1].priority)[0];
        pending.delete(id);
        selected.set(id, next.item);
        stopped = await review(next.item) !== "next";
      }
    } catch (error) {
      stopped = true;
      throw error;
    } finally { active = false; }
  }
  return {
    offer(items: {item: T; priority: number}[]) {
      if (stopped || selected.size >= limit) return;
      for (const entry of items) {
        const id = key(entry.item);
        if (!selected.has(id) && (!pending.has(id) || entry.priority > pending.get(id)!.priority)) pending.set(id, entry);
      }
      // Only the best remaining entries can consume the remaining review slots.
      const keep = limit - selected.size;
      for (const [id] of [...pending].sort((a, b) => b[1].priority - a[1].priority).slice(keep)) pending.delete(id);
      if (!active && pending.size) {
        active = true;
        task = Promise.allSettled([drain()]).then(([result]) => result);
      }
    },
    async settle() {
      const result = await task;
      if (result?.status === "rejected") throw result.reason;
    },
    get accepting() { return !stopped && selected.size < limit; },
    selected,
  };
}

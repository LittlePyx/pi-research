import { deniedRequestedFinding } from "./null-finding.ts";
import { describesWorkOfOthers, measurementCapability, ownMeasurement, requestsMeasurement } from "./measurement-results.ts";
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

// The final title-by-title lookups have a shared cap. Only break an
// overflow tie for the strongest matches to one search. Preserve all
// leading ties, request slots and the order of unrelated candidates.
// This never decides whether an abstract is admissible evidence.
export function orderMissingTitles<T extends { title:string }>(
  items:T[], limit:number, queries:string[], eligible:(item:T)=>boolean,
) {
  if (limit < 1 || items.length <= limit || !queries.length) return items;
  const groups = queries.map(words).filter(group => group.length >= 3);
  if (!groups.length) return items;
  const matches = items.map((item,index) => {
    if (!eligible(item)) return;
    const title = new Set(words(item.title));
    const options = groups.map(group => {
      const hits = group.filter(term => title.has(term));
      return {group, hits:hits.join(" "), coverage:hits.length / group.length, index};
    }).sort((a,b) => b.coverage - a.coverage);
    if (options[1]?.coverage === options[0].coverage) return;
    return options[0];
  });
  const group = matches[0]?.group;
  if (!group) return items;
  const same = matches.filter((m): m is NonNullable<typeof m> => m?.group === group);
  const lead = same.filter(m => m.index < limit);
  if (lead.length < limit) return items;
  const best = Math.max(...same.map(m => m.coverage));
  if (best < 0.5 || lead.every(m => m.coverage === best)) return items;
  const strongest = same.filter(m => m.coverage === best);
  if (strongest.length <= limit) return items;

  const seen = new Set(lead.filter(m => m.coverage === best).map(m => m.hits));
  const waiting = strongest.filter(m => m.index >= limit).map(m => {
    const repeated = seen.has(m.hits);
    seen.add(m.hits);
    return {index:m.index, repeated};
  }).sort((a,b) => Number(a.repeated)-Number(b.repeated));
  const ordered = items.slice();
  let next=0;
  for (const m of lead) {
    if (m.coverage === best) continue;
    const swap = waiting[next++].index;
    ordered[m.index] = items[swap];
    ordered[swap] = items[m.index];
  }
  return ordered;
}

export function shortlistByQueryEvidence<T extends { title: string; abstractText: string }>(candidates: T[], queries: string[], limit: number) {
  if (limit <= 0) return [];
  const score = queryEvidenceScorer(queries);
  return candidates.filter(candidate => reviewableAbstract(candidate.abstractText)).map(candidate => ({
    candidate, coverage: score(candidate.title + " " + candidate.abstractText),
  })).filter(hit => hit.coverage >= 0.5).sort((a, b) => b.coverage - a.coverage)
    .slice(0, limit).map(hit => hit.candidate);
}

// Interpret a paper's own initialisms for scheduling only. Keep source text
// (including the returned finding) untouched. A conflicting definition or
// an unrecognised spelling never earns extra overlap.
function resultDefinitions(abstract: string) {
  const definitions = new Map<string, {phrase: string; after: number; terms: Set<string>} | null>();
  for (const match of abstract.matchAll(/\(([A-Z]{3,8})\)/g)) {
    const key = match[1];
    const before = abstract.slice(Math.max(0, match.index - 192), match.index).trimEnd();
    const tokens = (before.match(/[A-Za-z\s‐‑–-]+$/)?.[0] || "").split(/[\s‐‑–-]+/).filter(Boolean).slice(-key.length);
    const phrase = tokens.join(" ").toLowerCase();
    const initials = tokens.map(token => token[0]).join("").toUpperCase();
    if (initials !== key || (definitions.has(key) && definitions.get(key)?.phrase !== phrase)) {
      definitions.set(key, null);
    } else if (!definitions.has(key)) {
      definitions.set(key, {phrase, after: match.index + match[0].length, terms: new Set(words(phrase))});
    }
  }
  return (sentence: string) => {
    const hits = new Set<Set<string>>();
    if (!/\b(?:we|our|here|this (?:work|study|paper))\b/i.test(sentence) ||
        /\b(?:not|never|no|prior|previous(?:ly)?|earlier|other studies|literature|et al|compared? (?:to|with)|unlike|instead of|without|fail(?:ed)? to|neither|in contrast|forecasts?|would|might|baseline|contrast to|rather than)\b/i.test(sentence)) return hits;
    // LSI-constant-free, for example, is not a finding about LSI itself.
    if (!/[A-Z]{3}/.test(sentence) || /…|\.{3}/.test(sentence)) return hits;
    const start = abstract.indexOf(sentence);
    for (const hit of sentence.matchAll(/(?<![\p{L}\p{N}_/+^‐‑–—−-])[A-Z]{3,8}(?![\p{L}\p{N}_/+^‐‑–—−-])/gu)) {
      const def = definitions.get(hit[0]);
      if (def && start >= def.after) hits.add(def.terms);
    }
    return hits;
  };
}

// Require the entire query in the unexpanded article. Only a separate,
// literal condition in the same finding can connect a defined term to it.
function scoreDefinedTerms(
  topics: string[][], article: string, abstract: string, concrete: string[],
  support: number, scores: number[],
) {
  const articleTerms = new Set(words(article));
  const complete = topics.filter(group => group.every(term => articleTerms.has(term)));
  if (!complete.length) return support;
  const definitions = resultDefinitions(abstract);
  const findings = new Set(words(concrete.join(" ")));
  const statements = concrete.map(sentence => ({terms: new Set(words(sentence)), defs: definitions(sentence)}));
  for (const group of complete) {
    // Start from the literal findings each time. Never combine partial
    // matches across search queries.
    const all = new Set(findings);
    const overlap = (terms: Set<string>) => group.filter(term => terms.has(term)).length / group.length;
    statements.forEach(({terms, defs}, i) => {
      for (const def of defs) {
        if (group.filter(t => def.has(t)).length < 2 || !group.some(t => !def.has(t) && terms.has(t))) continue;
        scores[i] = Math.max(scores[i], overlap(new Set([...terms, ...def])));
        for (const term of def) all.add(term);
      }
    });
    support = Math.max(support, overlap(all));
  }
  return support;
}

function unreportedMeasurement(scope:string) {
  const denied = deniedRequestedFinding(scope);
  return (sentence:string) => measurementCapability(sentence) || describesWorkOfOthers(sentence) || denied(sentence);
}

// Use the paper's own completed findings for priority. These scores schedule review only.
export function firstArrivalPriority(scope: string, queries: string[], purpose: "selection" | "review" = "review") {
  const positiveScope = positiveResearchScope(scope);
  const observations = purpose === "review" && requestsMeasurement(positiveScope);
  const unreported = observations ? unreportedMeasurement(positiveScope) : undefined;
  const coverage = queryEvidenceScorer(queries);
  const topics = queries.map(words).filter(group => group.length >= 3);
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
      !unreported?.(sentence) &&
      !/\b(?:future|could|can be used|aim to|plan to|potential to|candidates? for|needed to|did not measure|did not use|did not observe|were not measured)\b/i.test(sentence) &&
      /\b(?:measur(?:e|ed)|quantif(?:y|ied)|estim(?:ate|ated)|determin(?:e|ed)|confirm(?:ed)?|prov(?:e|ed)|demonstrat(?:e|ed)|establish(?:ed)?|deriv(?:e|ed)|observ(?:e|ed)|obtain(?:ed)?|show(?:ed)?|found|find|yield(?:ed)?|achiev(?:e|ed)|reveal(?:ed)?|detect(?:ed)?|report(?:ed)?|reduc(?:e|ed)|increas(?:e|ed)|decreas(?:e|ed))\b|\d\s*(?:±|%|\^\s*[+-])|(?:测得|证实|证明|验证了|观察到|结果表明)/i.test(sentence)
    );
    const findings = concrete.join(" ");
    const overall = coverage(article);
    let support = coverage(findings);
    const scores = concrete.map(coverage);
    if (overall === 1 && topics.length && concrete.length && /\([A-Z]{3,8}\)/.test(candidate.abstractText)) {
      support = scoreDefinedTerms(topics, article, candidate.abstractText, concrete, support, scores);
    }
    const best = concrete.map((sentence, i) => ({sentence, coverage:scores[i]}))
      .sort((a, b) => b.coverage - a.coverage)[0];
    const bestStatement = best?.coverage || 0;
    const specificity = focus(findings);
    // A measurement of an unrelated quantity in the same abstract cannot
    // justify moving a paper forward. Use literal terms from ONE query.
    const reported = observations && concrete.some(sentence => {
      if (!ownMeasurement(sentence)) return false;
      const terms = new Set(words(sentence));
      return topics.some(group => group.filter(term => terms.has(term)).length >= 2);
    });
    return {
      direct: concrete.length > 0 && overall >= 0.5 && support >= 0.55 &&
        (!abbreviations.length || abbreviations.some(term => usedAcronyms.has(term.toLowerCase()))),
      ...(observations ? {reported} : {}),
      score: 4 * support + 2 * bestStatement + specificity + overall,
      evidence: best?.sentence || "",
    };
  };
}

// Keep all selected papers and each direction's positions. Swap only a
// misleading lead for a direct observation within that same direction.
// Reserved routes, verification and abstract recovery keep their slots.
export function orderReportedMeasurements<T extends {title:string; abstractText:string}>(
  selected:T[], scope:string, queries:string[], direction:(paper:T)=>string,
) {
  if (selected.length < 2 || queries.length === 0) return selected;
  const focus = positiveResearchScope(scope);
  if (!requestsMeasurement(focus)) return selected;
  const unreported = unreportedMeasurement(focus);
  const assess = firstArrivalPriority(scope,queries);
  const coverage = firstArrivalPriority(scope,queries,"selection");
  const first = new Map<string,number>();
  const ordered = selected.slice();
  selected.forEach((paper,index) => {
    if (!reviewableAbstract(paper.abstractText)) return;
    const key = direction(paper);
    const lead = first.get(key);
    if (lead === undefined) {
      const {evidence} = coverage(paper);
      first.set(key, unreported(evidence) ? index : -1);
    } else if (lead >= 0) {
      const match = assess(paper);
      if (match.direct && match.reported) {
        ordered[lead] = paper;
        ordered[index] = selected[lead];
        first.set(key,-1);
      }
    }
  });
  return ordered;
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

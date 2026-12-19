import { coverageReview } from "./coverage-review.ts";
import { screeningResult } from "./explicit-results.ts";
import { comparesBoundsOnly, graphMatching, namesMatchingProblem } from "./algorithm-bounds.ts";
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
  return (sentence: string, requiredKey?:string) => {
    const hits = new Set<Set<string>>();
    if (!/\b(?:we|our|here|this (?:work|study|paper))\b/i.test(sentence) ||
        /\b(?:not|never|no|prior|previous(?:ly)?|earlier|other studies|literature|et al|compared? (?:to|with)|unlike|instead of|without|fail(?:ed)? to|neither|in contrast|forecasts?|would|might|baseline|contrast to|rather than)\b/i.test(sentence)) return hits;
    // LSI-constant-free, for example, is not a finding about LSI itself.
    if (!/[A-Z]{3}/.test(sentence) || /…|\.{3}/.test(sentence)) return hits;
    const start = abstract.indexOf(sentence);
    for (const hit of sentence.matchAll(/(?<![\p{L}\p{N}_/+^‐‑–—−-])[A-Z]{3,8}(?![\p{L}\p{N}_/+^‐‑–—−-])/gu)) {
      if (requiredKey && hit[0] !== requiredKey) continue;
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
  const locate = purpose === "selection" ? screeningResult(scope,queries) : undefined;
  const positiveScope = positiveResearchScope(scope);
  const matching = (purpose === "review" || !!locate) && graphMatching(positiveScope) &&
    queries.length > 0 && queries.every(graphMatching);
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
    const misleading = matching && comparesBoundsOnly(article);
    const findings = concrete.join(" ");
    const overall = coverage(article);
    const statedResult = locate && overall >= 0.5 && reviewableAbstract(candidate.abstractText) ? locate(candidate.abstractText) : undefined;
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
        !misleading &&
        (!abbreviations.length || abbreviations.some(term => usedAcronyms.has(term.toLowerCase()))),
      ...(observations ? {reported} : {}),
      score: 4 * support + 2 * bestStatement + specificity + overall,
      evidence: best?.sentence || "",
      ...(statedResult ? {statedResult} : {}),
      ...(locate && misleading ? {comparisonOnly:true} : {}),
    };
  };
}

// Only order already selected papers. Count "we measured" as the one
// measurement term when the authors quantify a requested quantity in
// the same clause as their own, previously defined subject.
function quantifiedMeasurement(query:string, focus:string, unreported:(s:string)=>boolean) {
  const group = words(query);
  if (group.length < 5 || !group.includes("measurement")) return;
  const required = focus.match(/\b[A-Z][A-Z0-9]{1,7}\b/g) || [];
  const unreliable = /\b(?:simulat\w*|synthetic|mocks?|forecast\w*|protocol|predict\w*|expected|planned|feasibility|proposed|possible|projected|future|hypothetical|artificial)\b/iu;
  const qualification = /\b(?:if|but|when|while|whereas|than|against|using|provided|only|assum\w*|can|could|should|requires?|may|might|likely|possibly|potential|limits?|indirect|estimate[ds]?|model\w*|theoretical)\b|[;:?]/iu;
  const comparison = /\b(?:reference|adopted|reported|published|taken|set to|review|injected|uncorrected|noise|calibration|control|fiducial|benchmark|unrelated|different|another|relative|proxy|input|external|others?|background|artifacts?|compar\w*)\b/iu;
  return ({title,abstractText}:{title:string; abstractText:string}) => {
    const text = title+" "+abstractText;
    const article = new Set(words(text));
    const acronyms = new Set(text.match(/\b[A-Z][A-Z0-9]{1,7}\b/g));
    const headline = new Set(words(title));
    if (!reviewableAbstract(abstractText) || !group.every(t => article.has(t)) || group.filter(t => headline.has(t)).length/group.length < 0.5 ||
        unreliable.test(text) || required.some(t => !acronyms.has(t))) return false;
    const definitions = resultDefinitions(abstractText);
    for (const sentence of abstractText.split(/(?<=[.!?。；;])\s+(?=[A-Z(])|[。；]/)) {
      const action = /^\s*[Ww]e (?:have |also |directly |independently |experimentally ){0,2}measure(?:d)? (?:the |our )?(?:[a-z]{4,18} ){0,2}([A-Z]{3,8}) /.exec(sentence);
      if (!action || qualification.test(sentence) || comparison.test(sentence) || !ownMeasurement(sentence) || unreported(sentence)) continue;
      const object = sentence.slice(action[0].length);
      // The same measured quantity must name the value and its error.
      // Allow a short mathematical symbol between the name and the '='.
      const value = /(?:^|, (?:and )?the )(?:[a-z]{4,18} ){0,2}([a-z]{3,30})\s*(?:\$[a-zA-Z](?:_[a-zA-Z0-9])?(?:\([a-zA-Z0-9_\\{}]{1,28}\))?\s*)?=\s*\(?[+-]?\d+(?:\.\d+)?\s*(?:±|\\pm)\s*\d+(?:\.\d+)?(?!\d|\.\d)/g;
      for (const result of object.matchAll(value)) {
        const endpoint = words(result[1])[0];
        if (!endpoint || endpoint==="measurement" || !group.includes(endpoint)) continue;
        for (const def of definitions(sentence,action[1])) {
          if (def.has(endpoint) || group.filter(t => t!=="measurement" && def.has(t)).length < 2) continue;
          if (group.filter(t => t==="measurement" || t===endpoint || def.has(t)).length/group.length >= 0.55) return true;
        }
      }
    }
    return false;
  };
}

// Strong screens can disagree only because of catalogue signals such as the
// length of an abstract. A finding here determines review order, never a verdict.
function matchingFinding(
  scope: string, queries: string[], topics?: {subject:string[]; focus:string[]}[],
) {
  if (queries.length !== 1) return;
  const focus = positiveResearchScope(scope);
  const query = queries[0], group = words(query);
  if (group.length < 6 || /\b(?:or|not)\b|[;|]/iu.test(query) ||
      /[<>≤≥%％]|\b(?:both|also require|whether|counterexamples?)\b|同时要求|能否|是否|反例/iu.test(focus)) return;
  // When the question and search use different languages, require the
  // subject AND the focus to have matching aliases from one frozen topic.
  const matchesAlias = (names:string[]) =>
    names.some(s => /\p{Script=Han}/u.test(s) && focus.includes(s)) &&
    names.some(s => {const t = words(s); return t.length && t.every(w => group.includes(w));});
  const aligned = topics?.length === 1 && matchesAlias(topics[0].subject) && matchesAlias(topics[0].focus);
  const guarantee = /\bguarantees?\b|保证/iu;
  const sufficient = /\bsufficient conditions?\b|充分条件/iu;
  const kind = guarantee.test(focus) ? guarantee : sufficient.test(focus) ? sufficient : undefined;
  if (requestsMeasurement(focus)) {
    const exact = quantifiedMeasurement(query, focus, unreportedMeasurement(focus));
    const object = new Set(words(focus));
    if (!exact || kind || (!aligned && group.some(t => t !== "measurement" && !object.has(t)))) return;
    return (paper: {title:string;abstractText:string}) => {
      if (exact(paper)) return "requested";
      const text = paper.title + " " + paper.abstractText;
      if (/\b(?:simulations?|synthetic|mocks?|forecasts?|projected|feasibility)\b/iu.test(text) &&
          !/\b(?:observations?|observed|survey data|real data|measured data)\b/iu.test(text) &&
          !paper.abstractText.split(/[.;。；]/u).some(ownMeasurement)) return "indirect";
    };
  }
  if (!kind || guarantee.test(focus) && sufficient.test(focus)) return;
  // The lexical query omits numbers and very short identifiers. In that
  // case (or a second condition) do not guess which restriction matters.
  const clauses = scope.split(/[。；;!！?？\n]|\.\s+/u).map(s => s.trim()).filter(Boolean);
  if (/\d|\b[A-Z]{1,2}\b/u.test(query) ||
      /\d|\b[A-Z]{2}\b/u.test(scope) ||
      clauses.some(s => !kind.test(s) && !/\b(?:is|are) adjacent\.?$/iu.test(s))) return;
  const demands = clauses.map(positiveResearchScope).filter(s => kind.test(s));
  if (demands.length !== 1 || /[?？]|\b(?:both|also (?:need|require)|must also)\b|还要|同时满足/iu.test(scope)) return;
  const demand = demands[0];
  if (/\b(?:or|not|no|without|optional|except|exclude|unnecessary)\b|或|不需要|不要求|不必|无需|不要|可选/iu.test(demand)) return;
  const instructions = new Set("find show prove establish need want recommend give under over guarantee sufficient condition".split(" "));
  const terms = words(demand).filter(t => !instructions.has(t));
  if (terms.some(t => !group.includes(t)) ||
      (!aligned && group.some(t => !instructions.has(t) && !terms.includes(t)))) return;

  // Accept a direct author claim or an explicitly numbered result in the
  // paper's own series. A proof verb elsewhere in the abstract is insufficient.
  const fit = group.length >= 7 && !aligned && kind === guarantee
    ? firstArrivalPriority(demand, queries) : undefined;
  const author = /^(?:(?:first|second|third|finally),\s+)?we (?:also |further |formally |then )?(?:establish|derive|prove|obtain) (?:an? |the )?(?:[a-z-]+ ){0,4}(?:guarantees?|sufficient conditions?) (?:for|on|under|of)\b/iu;
  const indirect = /\b(?:previous\w*|prior|references?|existing|cited|according|literature|classical|known|others?|et al|reviews?|claims?|reported|revisit\w*|recall\w*|summari[sz]\w*|conjectur\w*|propos\w*|future|may|might|would|could|can|should|will|hypothe\w*|empirical\w*|numerical\w*|training|experiment\w*|simulat\w*|only|fail\w*|lack\w*|unable|never|without|no|not|cannot|neither|except|instead|unlike|but|however)\b|\[\d|[?;:]/iu;
  const contradicted = /\b(?:impossib\w*|counterexamples?|invalid\w*|refut\w*|withdrawn|retracted|false|disprov\w*|incorrect|contradict\w*)\b/iu;
  return (paper: {title:string;abstractText:string}) => {
    if (!reviewableAbstract(paper.abstractText)) return;
    const text = paper.title + " " + paper.abstractText;
    const article = new Set(words(text));
    if (!group.every(term => article.has(term))) {
      // A general result can mention guarantees and still omit the core problem.
      // Preserve matching results, named theorems and proofs.
      if (fit) {
        if (fit(paper).direct || /\b(?:we (?:also )?(?:prove|derive|establish)|theorem|proposition|proof)\b/iu.test(text)) return;
        // Acronyms may expand to the missing terms. Keep the original rule
        // for empirical work, but do not infer a topic gap in a guarantee.
        if (!/\b[A-Z]{2,8}\b/u.test(text) && group.filter(term => !article.has(term)).length >= 2) return "indirect";
      }
      if (!kind.test(text) && !/\b(?:guaranteed|theorem|bounds?|proof|sufficient)\b/iu.test(text)) return "indirect";
      return;
    }
    const title = new Set(words(paper.title));
    if (group.filter(t => title.has(t)).length < 3 || contradicted.test(text)) return;
    const ownSeries = /\b(?:we (?:prove|establish|derive)|results? (?:is|are) established)\b/iu.test(paper.abstractText);
    for (const line of paper.abstractText.split(/(?<=[.!?])\s+(?=[A-Z])/u)) {
      if (!kind.test(line) || indirect.test(line)) continue;
      const theorem = ownSeries && /\(Theorem \d+[a-z]?\)\.?$/u.test(line) &&
        /\b(?:restores|establishes|provides|yields|achieves|is established)\b/iu.test(line);
      if (!author.test(line.trim()) && !theorem) continue;
      // At most one term can come from the title. All other requirements
      // must occur together in a single original sentence.
      const present = new Set(words(line.replace(/\bnon[- ]/giu,"non")));
      const missing = group.filter(t => !present.has(t));
      if (missing.length <= 1 && missing.every(t => title.has(t) && !present.has("non"+t))) return "requested";
    }
  };
}

// Keep the selected papers and each direction's positions. Replace a
// misleading lead only if the same direction already has a better fit.
// Reserved routes, verification and abstract recovery keep their slots.
export function orderEvidenceForReview<T extends {title:string; abstractText:string}>(
  selected:T[], scope:string, queries:string[], direction:(paper:T)=>string,
) {
  if (selected.length < 2 || queries.length === 0) return selected;
  const focus = positiveResearchScope(scope);
  const observations = requestsMeasurement(focus);
  const matching = !observations && graphMatching(focus) && queries.every(graphMatching);
  if (!observations && !matching) return selected;
  const unreported = unreportedMeasurement(focus);
  const assess = firstArrivalPriority(scope,queries);
  const coverage = firstArrivalPriority(scope,queries,"selection");
  const exact = observations && queries.length === 1 ? quantifiedMeasurement(queries[0],focus,unreported) : undefined;
  const first = new Map<string,number>();
  const ordered = selected.slice();
  selected.forEach((paper,index) => {
    if (!reviewableAbstract(paper.abstractText)) return;
    const key = direction(paper);
    const lead = first.get(key);
    if (lead === undefined) {
      const misleading = matching
        ? comparesBoundsOnly(paper.title + ". " + paper.abstractText)
        : unreported(coverage(paper).evidence);
      first.set(key, misleading ? index : -1);
    } else if (lead >= 0) {
      const match = assess(paper);
      const supported = matching
        ? namesMatchingProblem(focus,paper.title + ". " + paper.abstractText)
        : match.reported;
      if ((match.direct && supported) || exact?.(paper)) {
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
// Resolve only the named observation, never "a correlation" by itself.
// A pulsar-timing array can be described by the timed pulsars and their
// cross-correlations. Hellings–Downs is the angular dependence (arXiv:2306.16213, Fig. 1).
function observedTerms(text: string) {
  const terms = new Set(words(text));
  if (/\bpulsar[- ]timing data\b/iu.test(text) && /\bamong (?:[2-9]|\d{2,}) pulsars\b/iu.test(text) &&
      /\bcorrelated\b/iu.test(text)) terms.add("array");
  if (terms.has("correlation") && /\bHellings[-–— ]Downs (?:pattern|curve|correlations?)\b/iu.test(text)) terms.add("angular");
  return terms;
}

// Only rank clear positive observations ahead of an explicitly inadequate
// instrument or a limit the question excludes. Ambiguous results keep their slot.
function observationForReview(scope: string, queries: string[]) {
  if (queries.length !== 1 || /\b[A-Z]{2}\b/u.test(scope) || /[^a-z\s.,'’–—-]/iu.test(scope + queries[0]) ||
      /\b(?:both|whether|guarantees?|theorem|must|also require|counterexamples?)\b/iu.test(scope) ||
      /\b(?:or|not|without)\b/iu.test(queries[0])) return;
  const [goal, ...rest] = scope.trim().split(/\.\s+|\n/u).map(s => s.trim()).filter(Boolean);
  if (!goal || rest.some(s => !/\b(?:is|are) adjacent\.?$/iu.test(s) || /\b(?:not|except)\b/iu.test(s)) ||
      !/\b(?:observational|observed|empirical|observations?|survey)\b/iu.test(goal) ||
      !/\bevidence (?:for|of)\b/iu.test(goal) ||
      /\b(?:or|and|not|no|absence|without|optional|except|limits?|exclude|lack|against|negative|upper|forecast|simulated|indirect|between)\b/iu.test(goal)) return;

  const general = new Set("find show report survey observed observation observational empirical evidence data result detection search".split(" "));
  const group = words(queries[0]).filter(t => !general.has(t) && t !== "measurement");
  const requested = new Set(words(goal));
  const finding = words(goal.split(/\bevidence (?:for|of)\b/iu)[1]);
  if (group.length < 5 || group.some(t => !requested.has(t)) ||
      finding.filter(t => group.includes(t)).length < 2) return;
  const terms = [...requested].filter(t => !general.has(t));
  const excludesLimits = rest.some(s => /^(?:(?:upper )?limits?(?: without (?:[a-z-]+ )?evidence)?|non[- ]?detections?)(?:,| (?:is|are) adjacent)/iu.test(s));
  const coverage = firstArrivalPriority(goal, queries);
  const hits = (s: string) => {
    const present = new Set(words(s));
    return group.filter(t => present.has(t)).length;
  };
  const insufficient = /\b(?:(?:do|does|did) not (?:yet )?reach the sensitivity (?:needed |required )?to detect|insufficient sensitivity to detect)\b/iu;
  const denied = /\b(?:no (?:statistically )?(?:significant |clear |convincing )?evidence (?:for|of)|(?:do|does|did) not (?:detect|observe|find evidence))\b/iu;
  const report = /^we (?:(?:also|further|now) )?(?:report|find|detect|present|obtain|provide) (?:(?:multiple|several|independent) lines of |(?:strong|direct|clear|statistically significant|observational|empirical) )?evidence (?:for|of)\b/iu;
  const uncertain = /\b(?:previous\w*|prior|literature|reported|according|hypothe\w*|could|would|may|might|propos\w*|possib\w*|can|aim|lack\w*|no|not|without|fail\w*|future|unclear|questionable|unrelated|claim\w*|review\w*|against|however|instead|only|but|plan|expected to|predicted|training|virtual|idealized|poorly)\b|\[\d|[?;:]/iu;
  const simulation = /\b(?:simulat\w*|synthetic|mocks?|artificial|forecasts?)\b/iu;
  const conflict = /\b(?:retract\w*|withdraw\w*|contradict\w*|spurious|unsupported|unverified|inconclusive|tentative|preliminary|invalid\w*|reversed|vanish\w*|disappear\w*|art[ie]facts?|malfunction|(?:not|never) (?:robust|(?:be )?replicated|(?:statistically )?significant)|fail\w* to replicate|consistent with noise|(?:weak|uncertain) evidence|evidence (?:is|remains) weak)\b/iu;

  return (paper: {title: string; abstractText: string}) => {
    const {title, abstractText} = paper;
    const text = title + " " + abstractText;
    if (!reviewableAbstract(abstractText) || hits(title) < 3 || simulation.test(text) || conflict.test(text)) return;
    const lines = abstractText.trim().split(/(?<=[.?!;])\s+(?=[A-Z])/u);
    const missing = lines.some(s => {
      const clause = insufficient.exec(s) || (excludesLimits && denied.exec(s));
      return clause && hits(s) >= 3 && hits(s.slice(clause.index + clause[0].length)) >= 2 &&
        !describesWorkOfOthers(s) && !/\b(?:previous\w*|prior|earlier|former|competing|literature|other studies|et al|they|reported|according|however|but|yet we)\b/iu.test(s);
    });
    const direct = coverage(paper).direct;
    if (missing) {
      if (!direct && !/\b(?:we (?:also )?(?:detect|observe|measure|find evidence)|first detection|is detected|confirms?)\b/iu.test(abstractText) &&
          !lines.some(s => report.test(s) || (/\b(?:strong|direct|clear) evidence for\b/iu.test(s) && hits(s) >= 2))) return "indirect";
      return;
    }
    if (!direct || /[?]|\b(?:no|without|against|absence)\b/iu.test(title) || denied.test(abstractText) || insufficient.test(abstractText)) return;
    const complete = (text: string) => {
      const present = observedTerms(text);
      return terms.every(t => present.has(t));
    };
    for (const [i, line] of lines.entries()) {
      if (!report.test(line) || uncertain.test(line) || hits(line) < 3 ||
          !/\b(?:data(?:set)?s?|survey|observations?|measured|observed)\b/iu.test(line)) continue;
      const head = words(line.replace(report, ""))[0];
      if (!head || !finding.includes(head)) continue;
      if (complete(line)) return "requested";
      // Only the immediately following statement about the same observable
      // can supply missing terms. Context in the title or introduction cannot.
      const next = lines[i + 1] || "";
      const same = /^(?:the|these) ([a-z]{4,})\b/iu.exec(next);
      if (!same || uncertain.test(next)) continue;
      const observable = words(same[1])[0];
      if (!observable || !requested.has(observable)) continue;
      if (!words(line).includes(observable) &&
          !(observable === "correlation" && /\bcorrelated\b/iu.test(line))) continue;
      if (/\b(?:follows?|shows?|matches?|reveals?|agrees?)\b/iu.test(next) && complete(line + " " + next)) return "requested";
    }
  };
}

export function requestedReviewFinding(
  scope: string, queries: string[], topics?: {subject:string[]; focus:string[]}[],
) {
  return matchingFinding(scope, queries, topics) ||
    (queries.length===1 ? coverageReview(scope,queries[0],topics) : undefined) ||
    observationForReview(scope, queries);
}

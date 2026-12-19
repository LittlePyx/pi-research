import { requiredScopeClauses } from "./scope-language.ts";
import { explicitReviewContrast, compactResultScope as compact, onlyResultTerms as only } from "./explicit-results.ts";

// A second preference is limited to a direct contrast within one search.
// These labels allocate review time only. They never create evidence,
// satisfy a citation, or determine a recommendation.
const forest = /\b(?:lyman|ly)[ -]?(?:alpha|a|α)(?: \((?:lya|lyα)\))? forest\b|莱曼(?:阿尔法|α)森林/iu;
const acoustic = /\b(?:baryon acoustic oscillations?|BAO)\b|重子声学振荡/iu;
const distanceTerms = /\b(?:from|lyman|alpha|lya|forest|baryon|acoustic|oscillations?|bao|expansion|hubble|parameters?|rates?|distances?|measurements?|measured|which|constrain(?:ts?)?|data|sets?|or|observational|actual|direct)\b|使用|通过|基于|莱曼|阿尔法|森林|重子|声学|振荡|距离|约束|膨胀率|实测|测量|测得|数据|或|实际|观测/giu;
const switched = /\b(?:switched linear|linear switched) systems?\b|切换线性系统|线性切换系统/iu;
const dwell = /\bdwell[-‐ ]time\b|驻留时间/iu;
const stability = /\bexponential stability\b|指数稳定性/iu;
const stabilityTerms = /\b(?:switched|linear|systems?|dwell|time|exponential|stability|explicit|sufficient|conditions?|tests?|imply|guarantee|ensure|or|criteria|criterion)\b|基于|利用|驻留时间|切换|线性|系统|判断|保证|指数稳定性|明确|充分条件|判据|或/giu;

function describesExclusion(extra: string, terms: RegExp) {
  const end = /(?:\b(?:is|are) adjacent\.?|的?不算)$/iu;
  return end.test(extra) && only(extra.replace(end,""), terms);
}

function contrast(scope: string, query: string) {
  const clauses = requiredScopeClauses(scope);
  const [goal, extra] = clauses;
  if (!goal || clauses.length > 2 || compact(clauses.join(" ")) !== compact(scope)) return;
  // Only a clarification of the same result type can be ignored. An
  // additional sample, regime, precision or other constraint opts out.
  if ([goal,query].every(s => forest.test(s) && acoustic.test(s) && only(s,distanceTerms)) &&
      /\b(?:measured|measurements?)\b|实测|测得|测量/iu.test(goal) &&
      /\bdistance(?:s| constraints?)? or (?:expansion|Hubble)|距离(?:约束)?或膨胀率/iu.test(goal) &&
      (!extra || describesExclusion(extra, /\b(?:forecast\w*|clustering|analysis|without|such|measurements?|or)\b|只有|仅|预报|预测|或|聚类分析/giu))) return "distance";
  if ([goal,query].every(s => switched.test(s) && dwell.test(s) && stability.test(s) && only(s,stabilityTerms)) &&
      /\b(?:conditions?|tests?|criteria|criterion)\b|充分条件|判据/iu.test(goal) &&
      (!extra || describesExclusion(extra, /\b(?:stability|without|rate|or|nonlinear|systems?|alone)\b|只说明|仅|稳定|而不给|速率|或|研究|非线性系统/giu))) return "stability";
}
const uncertain = /\b(?:simulat\w*|mocks?|synthetic|forecast\w*|future|predict\w*|previous\w*|quot\w*|review\w*|cited|prior|earlier|another|literature|borrow\w*|imported|illustrative|hypothetical|emulated|illustration|reproduc\w*|adopt\w*|assum\w*|fiducial|projected|propose to|can|could|would|may|might|possible|expected|aim\w*|plan\w*|unable|not|without|no|neither|never|fails?|failed|et al|others?|if|unless|limits?|inconclusive|unconfirmed|incorrect|mistake|retract\w*)\b/iu;
const simulation = /\b(?:simulat\w*|synthetic|mocks?)\b/iu;
const wrongSample = /\b(?:galax(?:ies|y)|supernovae?|other tracers?|low[- ]redshift|different (?:data|sample)|C IV|21[- ]?cm)\b/iu;
const measured = /\b(?:H|D_[HM])\s*\(z[^)=]{0,25}\)(?:\s*\/\s*r_d)?\s*=\s*\(?(\d+(?:\.\d+)?)\s*(?:±|\\pm|\+\/-)\s*(\d+(?:\.\d+)?)/u;

// A result can follow details of the same data or method, but an
// unexplained change of subject breaks the chain.
const methodDetail = /\b(?:method\w*|robustness|validation|consistency|fits?|data splits?|analysis|spectra|dataset)\b/iu;
const designDetail = /\b(?:method\w*|subsystems?|controller\w*|control law|synthesis|switching|dwell[- ]time)\b/iu;
const disownsResult = /\b(?:false|wrong|unproved|unsubstantiated|quotes?|quoted|quotation|is from (?:a |an )?(?:prior|previous|earlier)|(?:is|was|are|were) (?:only |merely )?(?:a |an )?(?:prediction|simulation|forecast|illustration|conjecture))\b/iu;

function distanceReport(title: string, body: string, rows: string[]) {
  if (!forest.test(title+" "+body)) return;
  const hasValue = /\b(?:H|D_[HM])\s*\(|\b(?:we measure|distance measurements?|expansion rate|hubble parameters?)\b/iu.test(body);
  if (!hasValue && simulation.test(title+" "+body) && (!acoustic.test(title+" "+body) ||
      /\b(?:validation|validate|tests?)\b/iu.test(title))) return "indirect";
  if (!forest.test(title) || !acoustic.test(title) || uncertain.test(title) || title.includes("?") || wrongSample.test(title)) return;
  const setup = rows.findIndex(line => forest.test(line) && acoustic.test(line) && !uncertain.test(line) &&
    /\bwe (?:report|present|measure)\b/iu.test(line) && /\b(?:data|dataset|observations?|survey|spectra)\b/iu.test(line));
  if (setup < 0 || setup > 2 || rows.slice(0,setup).some(s => simulation.test(s) || wrongSample.test(s))) return;
  for (const line of rows.slice(setup)) {
    // Tests on mocks may validate a method, but a switch to another
    // source of data breaks the link between the sample and the number.
    if (simulation.test(line) && /\btests? (?:using|on|with) (?:synthetic|simulated|mock) data\b/iu.test(line) &&
        !/\b(?:measure\w*|results? (?:below|follow))\b/iu.test(line)) continue;
    if (uncertain.test(line) || wrongSample.test(line)) return;
    if (!/^(?:for a given [^;:]{1,96},\s+)?we (?:also )?measure\b/iu.test(line)) {
      if (line !== rows[setup] && (!methodDetail.test(line) || /\b(?:different|other|new sample)\b/iu.test(line))) return;
      continue;
    }
    const m = measured.exec(line);
    if (m && Number(m[1]) > 0 && Number(m[2]) > 0 && m.index + m[0].length <= 245 &&
        !/[;:]/u.test(line.slice(0,m.index))) return "requested";
  }
}

function stabilityReport(title: string, body: string, rows: string[]) {
  const nonlinear = /\bnon[-‐‑\s]?linear\b/iu;
  const linear = (s: string) => s.replace(/non[-‐‑\s]?linear/giu,"nonlinear");
  if (nonlinear.test(title) && /\bswitched\b/iu.test(title) && !switched.test(linear(title+" "+body)) &&
      !/\blinear (?:sub)?systems?\b/iu.test(linear(body))) return "indirect";
  if (!switched.test(linear(title)) || uncertain.test(title) || title.includes("?") || nonlinear.test(title)) return;
  const setup = rows.findIndex(s => switched.test(s) && dwell.test(s) && !uncertain.test(s) &&
    /\b(?:we|this (?:paper|study|work)|the authors)\b/iu.test(s));
  if (setup < 0 || setup > 2) return;
  for (const line of rows.slice(setup)) {
    if (nonlinear.test(line) || /\b(?:estimation errors?|observers?|counterexamples?|conjectur\w*|open problem|different (?:model|system)|other systems?)\b/iu.test(line)) return;
    if (line.length > 500) return;
    if (line !== rows[setup] && !/\bsufficient conditions?\b/iu.test(line)) {
      if (!designDetail.test(line) || (uncertain.test(line) && !/\bsubsystems? may be (?:exponentially )?unstable\b/iu.test(line))) return;
      continue;
    }
    if (uncertain.test(line)) return;
    if (/^(?:a )?sufficient conditions? (?:is|are) (?:given|derived|obtained|established|provided|proved|proven)\b.{0,90}\b(?:guarantee|ensure) (?:both )?exponential stability\b(?! of (?!the (?:linear )?switched system))/iu.test(line) &&
        (dwell.test(line) || switched.test(line) || (/\bADT\b/u.test(line) && /\(ADT\)/u.test(rows[setup])))) return "requested";
  }
}

export function reportedResultForReview(scope: string, queries: string[]) {
  if (!scope.trim() || scope.length > 460 || queries.length !== 1 || queries[0].length > 160) return;
  const topic = dwell.test(scope) || forest.test(scope) ? contrast(scope,queries[0]) : undefined;
  const explicit = !topic && explicitReviewContrast(scope,queries[0]);
  if (!topic && !explicit) return;
  const assess = topic === "distance" ? distanceReport : stabilityReport;
  return (paper: {title:string; abstractText:string}) => {
    const title = paper.title.replace(/[$]/gu,"");
    const body = paper.abstractText.replace(/[$]/gu,"");
    if (!title.trim() || !body.trim() || /\b(?:erratum|correction|retract\w*|withdraw\w*|review|comment on|survey of)\b/iu.test(title) ||
        disownsResult.test(body) ||
        /\b(?:withdraw\w*|retract\w*|incorrect|unsupported|invalid(?:ated)?|ruled out|we (?:do not|cannot)|do(?:es)? not (?:hold|apply|prove|imply|establish)|not (?:a |our )?(?:measurement|sufficient|valid|established|confirmed|supported|reliable|substantiated|statistically significant))\b/iu.test(body)) return;
    if (explicit) return explicit(paper);
    const rows = body.split(/(?<=[.!?])\s+(?=[A-Z])/u).map(s=>s.trim()).filter(Boolean);
    return assess(title,body,rows);
  };
}

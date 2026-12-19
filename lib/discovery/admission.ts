import { publicationNotice } from "./publication-notice.ts";
import { contradictsCavityExperiment, principalScopeMatch, treeTemperatureScope } from "./scope-concepts.ts";
import { conflictsWithTreeStudy } from "./reconstruction-target.ts";
import { positiveResearchScope } from "./scope-language.ts";
export { positiveResearchScope };

// Admission is distinct from provider ranking and from scientific review. Only the
// title and abstract say what a result is about; a venue, query or citation does not.
export type TopicRule = {subject: string[]; focus: string[]; context?: string[]};

function normalized(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
}

export function parseTopicRules(value: unknown): TopicRule[] {
  function aliases(list: unknown): string[] {
    if (!Array.isArray(list)) return [];
    const phrases = list.filter((item): item is string => typeof item === "string" && item.length <= 100)
      .map(normalized).filter(item => item.length >= 2 && !generic.has(item));
    return [...new Set(phrases)].slice(0, 20);
  }
  const rows = Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
  return rows.slice(0,4).flatMap(row => {
    if (!row || typeof row !== "object" || !Array.isArray(row.focus)) return [];
    const subject = aliases(row.subject);
    const focus = aliases(row.focus);
    const context = aliases(row.context);
    return subject.length && (!row.focus.length || focus.length) ? [{subject,focus,context}] : [];
  });
}

const generic = new Set(("a an and are as at be by for from in into is of on or the to using with without " +
  "work study studies paper papers research method methods results new recent latest analysis data based " +
  "measurement measurements techniques detection system systems application applications " +
  "quality measured measuring follow up ground practical general interest space topic article articles problem 问题 关注 研究 论文 方法 近期 最新 " +
  "质量 测量 观测 数据 结果 特别是 发现 使用 确认 探究 应用 方向 通过 及 与 为 有 的").split(/\s+/));
const segmenter = new Intl.Segmenter(undefined,{granularity:"word"});
function terms(text: string) {
  return [...new Set([...segmenter.segment(normalized(text))].filter(s=>s.isWordLike).map(s=>s.segment)
    .filter(s=>s.length>=2 && !generic.has(s) && !/^\d+$/u.test(s)))];
}

function phrase(alias:string) {
  if (/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(alias)) return (text:string)=>text.includes(alias);
  const pattern = alias.split(" ").map(word => {
    if (word.length <= 3 || !/^[a-z]+$/.test(word)) return word;
    if (word.endsWith("ies")) return word.slice(0, -3) + "(?:y|ies)";
    if (word.endsWith("y")) return word.slice(0, -1) + "(?:y|ies)";
    if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1) + "s?";
    return word + "s?";
  }).join("(?: (?:of|the|for|in|of the))? ");
  const regex=new RegExp("(?:^| )"+pattern+"(?= |$)","u");
  return (text:string)=>regex.test(text);
}

// Select a bounded set for abstract lookup. A title alone never bypasses admission.
export function promisingTitle(title:string, queries:string[], rules:TopicRule[]) {
  if (publicationNotice(title)) return false;
  const text=normalized(title);
  if (rules.some(rule=>[...rule.subject,...rule.focus].some(alias=>terms(alias).length>=2 && phrase(alias)(text)))) return true;
  return queries.some(q=>terms(q).filter(word=>phrase(word)(text)).length>=2);
}

// In an expanded instrument name, a word describes the name, not necessarily
// what the authors studied. Keep the acronym so the required context can match.
function objectEvidence(text:string) {
  return text
    .replace(/\b(?:[A-Z][\p{L}\p{N}-]*\s+(?:(?:[A-Z][\p{L}\p{N}-]*|of|for|the|and|velocity)\s+){0,8})(?:Satellite|Searcher|Telescope|Spectrograph|Observatory|Detector|Instrument)\s*\(([\p{L}\p{N}-]{2,16})\)/gu, "$1")
    // A study of a host remains evidence about the host. An independent
    // mention of the object anywhere else in the paper survives this reduction.
    .replace(/\b(?:[\p{L}]+[- ](?:host(?:ing)?|bearing))[- ](stars?|galaxies|galaxy|cells?|organisms?|materials?)\b/giu,"$1")
    .replace(/(?:系外行星|行星)(?:的)?(?:宿主恒星|宿主星|母恒星)/gu,"恒星");
}

// Papers often use a planet class in the title and call it "the inner planet"
// in the abstract. Expand the broad class only; narrow requested classes keep
// their own meanings. Focus and observing context still have to match.
function subjectAliases(aliases: string[]) {
  if (!aliases.some(alias=>/^(?:(?:transiting )?exoplanets?|extrasolar planets?|系外行星)$/.test(alias))) return aliases;
  return [...new Set([...aliases,"sub neptune","mini neptune","super earth","super jovian","hot jupiter","warm jupiter","超级地球","亚海王星","迷你海王星","热木星"])];
}

function requiresPlanetVelocities(scope:string) {
  return /(?:exoplanet|extrasolar|planet|行星)/iu.test(scope)
    && /(?:用|通过|结合|依靠|基于|要求|使用|using|with|from|via|require[ds]?|combining)[^。.;；]{0,65}(?:径向速度|视向速度|radial[ -]velocit|\bRVs?\b)/iu.test(scope)
    && /(?:mass|densit|质量|密度)/iu.test(scope);
}

function hasVelocityObservations(text:string) {
  const method=/(?:\bradial[ -]velocit(?:y|ies)\b|\bRVs?\b|\bDoppler\b|径向速度|视向速度|\b(?:HARPS(?:-N)?|CARMENES|ESPRESSO|HIRES|MAROON-X|NIRPS|SOPHIE|NEID|HPF|KPF)\b)/iu;
  const observation=/(?:\b(?:data|measurements?|observations?|observed|obtained|confirm(?:s|ed)?|present|analy[sz]ed|combined|detected|monitored|collected|archival|spectra|fit|reveal(?:s|ed)?|time series|measured)\b|实测|取得|测得|使用了|观测数据|联合拟合|证实)/iu;
  const prospective=/(?:\b(?:future|forthcoming|predicted (?:RV|radial)|absence of radial velocities|without (?:an? )?(?:measured )?(?:radial.velocity|RV)|will provide|propos(?:e|ed|al)|prospects?|will (?:allow|enable|require|measure)|not yet|no (?:available |dynamical |precise )?(?:mass |velocity )?measurements?|(?:suitable|promising|ideal|excellent|favorable|favourable) (?:candidate|target)|targets? for (?:further |additional )?(?:radial|RV|follow.up))\b|未来|有待|尚无|尚未|后续可)/iu;
  return text.split(/(?<!\d)[.!?。！？;；]|[.!?](?!\d)/u).some(sentence =>
    method.test(sentence) && observation.test(sentence) && !prospective.test(sentence));
}

function surveyOnlyMeasuresStar(title:string,abstractText:string) {
  const mentions=[title,...abstractText.split(/(?<!\d)[.!?。！？;；]|[.!?](?!\d)/u)]
    .map(objectEvidence).filter(s=>/\bTESS\b|transiting exoplanet survey satellite/iu.test(s));
  const stellar=/\b(?:stellar (?:rotation|activity|variability|pulsations?|oscillations?)|rotation (?:period|signal)|asteroseismology|starspots?)\b|恒星(?:自转|活动|振荡)|星震/iu;
  const planetary=/\b(?:transits?|transiting (?:planets?|exoplanets?)|planetary (?:signal|ephemeris)|planet candidates?|TOI[- ]?\d+)\b|行星凌日|凌星信号/iu;
  return mentions.length>0 && mentions.every(s=>stellar.test(s) && !planetary.test(s));
}

function contradictsTessDiscovery(text:string) {
  // Distinguish explicit discovery credit from later measurements by a survey.
  // A multi-planet paper can genuinely report both origins.
  const other=/\b(?:initially|originally|first)\s+(?:an?\s+)?(?:K2|Kepler|CoRoT|WASP)\s+candidate|\b(?:discovered|first (?:detected|identified))\s+(?:by|using|with|in)\s+(?:(?:data|photometry|light curves?)\s+from\s+)?(?:the\s+)?(?:K2|Kepler|CoRoT|WASP)\b/iu;
  const tess=/(?:\bTESS\b\s+(?:mission\s+)?(?:first\s+|initially\s+|has\s+)?(?:discovered|found|identified|detected)\b|\b(?:discovered|first detected|initially detected|initially identified)\s+(?:by|using|with|in)\s+(?:(?:data|photometry|light curves?)\s+from\s+)?(?:the\s+)?TESS\b)/iu;
  return other.test(text) && !tess.test(text);
}

// A degraded query plan may carry no aliases. An instrument and a stellar
// velocity series still cannot establish an empirical planet-mass result.
function hasPlanetMassResult(title:string,text:string) {
  const target=/\b(?:exoplanets?|planets?|planetary system|[A-Za-z]+[- ](?:Neptune|Jupiter|Jovian|Earth|Saturn)s?|TOI[- ]?\d+)\b|系外行星|亚海王星|超级地球/iu;
  const directObject=target.test(title) ||
    /\b(?:we (?:discover|report|confirm|characteri[sz]e)|we present the (?:discovery|confirmation|characteri[sz]ation))\b[^.!?]{0,100}\b(?:transiting planet|exoplanet|sub[- ]Neptune|hot Jupiter)\b/iu.test(text);
  if (!directObject) return false;
  const values=/(?:\b(?:mass(?:es)?|(?:bulk |mean )?densit(?:y|ies))\s*(?:(?:of|is|are|about|around|approximately|below|limit of)\s*)?(?:[=:~≈<>$\\( ]|sim|lesssim|leq)*\d|\b(?:M[\s$_{\\]*(?:oplus|earth|jup|jupiter)|earth[- ]mass(?:es)?|jupiter[- ]mass(?:es)?)\b|[质量密度]{2}约?为\s*[0-9])/iu;
  const result=/(?:\b(?:derived|determined|measured|refined|updated|constrained|yield(?:s|ed)?|resulted in|we (?:measure|report|determine|constrain|infer|confirm))\b[^.!?]{0,100}\b(?:mass(?:es)?|bulk densit(?:y|ies))\b|\b(?:mass(?:es)?|bulk densit(?:y|ies))\b[^.!?]{0,48}\b(?:was|were|are) (?:measured|determined|constrained)|测得.{0,36}(?:质量|密度))/iu;
  const prospective=/(?:\b(?:predicted|hypothetical|simulated|empirical mass.radius|will provide|will allow|future measurements?|suitable target|prime target|proposed|no dynamical|assum(?:ed|ing) (?:an? )?mass)\b|预测|未来|尚未)/iu;
  return text.split(/(?<!\d)[.!?。！？;；]|[.!?](?!\d)/u).some(sentence=>
    !prospective.test(sentence) && (values.test(sentence) || result.test(sentence)));
}

export function discoveryAdmission(name:string,scope:string,coreQueries:string[],rules:TopicRule[] = []) {
  const positiveScope=positiveResearchScope(scope);
  const needsVelocities=requiresPlanetVelocities(positiveScope);
  const requiresReconstruction=treeTemperatureScope(positiveScope);
  const needsTessDiscovery=/\bTESS\b.{0,22}(?:发现的|探测到的)|(?:discovered|first detected|identified) (?:by|with|using) TESS|TESS.discovered/iu.test(positiveScope);
  const compiled = rules.map(rule => ({
    subject: subjectAliases(rule.subject.filter(alias => !rule.context?.includes(alias))).map(phrase),
    focus: rule.focus.map(phrase),
    // The observed result may say "a mass of 13.9" instead of "planet mass".
    // Only substitute for an equivalent broad measurement in this same rule.
    acceptsMeasuredPlanet: rule.focus.some(alias=>/^(?:(?:planetary|planet|bulk) (?:masses|mass|density|densities)|(?:rv |radial velocity )?(?:mass measurements?|mass determination)|(?:radial velocity|rv) confirmation|行星质量|行星密度|质量测量|密度测量|径向速度确认)$/u.test(alias)),
    context: (rule.context || []).map(phrase),
  }));
  const coreGroups = coreQueries.map(positiveResearchScope).map(terms).filter(group=>group.length>=3).map(group=>group.map(phrase));
  const groups = [positiveResearchScope(name||""),positiveResearchScope(scope),...coreQueries.map(positiveResearchScope)]
    .map(terms).filter(g=>g.length).map(group=>group.map(phrase));
  return (candidate:{title:string;abstractText:string;preprintNotice?:string})=>{
    if (candidate.preprintNotice || publicationNotice(candidate.title,candidate.abstractText)) return false;
    const title=normalized(candidate.title || "");
    const raw=(candidate.title || "")+" "+(candidate.abstractText || "");
    const text=normalized(raw);
    if (contradictsCavityExperiment(positiveScope,candidate.title || "",candidate.abstractText || "")) return false;
    if (needsTessDiscovery && (contradictsTessDiscovery(raw) || surveyOnlyMeasuresStar(candidate.title || "",candidate.abstractText || ""))) return false;
    const scientificText=objectEvidence(raw);
    if (needsVelocities && !hasVelocityObservations(scientificText)) return false;
    const confirmedScope = needsVelocities && needsTessDiscovery;
    if (confirmedScope &&
        (!/\bTESS\b|transiting exoplanet survey satellite/iu.test(raw) ||
         !hasPlanetMassResult(candidate.title || "",scientificText))) return false;
    const studied=normalized(scientificText);
    const principal = principalScopeMatch(positiveScope,candidate.title,candidate.abstractText);
    if (principal === false) return false;
    if (requiresReconstruction && conflictsWithTreeStudy(positiveScope,candidate.title,candidate.abstractText)) return false;
    if (compiled.length) {
      const inContext = compiled.filter(rule=>!rule.context.length || rule.context.some(hit=>hit(text)));
      if (!inContext.length) return false;
      if (inContext.some(rule=>rule.subject.some(hit=>hit(studied)) && (!rule.focus.length || rule.focus.some(hit=>hit(text)) || (confirmedScope && rule.acceptsMeasuredPlanet)))) return true;
      // A nearly literal hit on a specific core query may use terminology absent
      // from the planned aliases. A single generic keyword is never this fallback.
      if (principal === true) return true;
      const fallbackText = inContext.some(rule=>rule.subject.some(hit=>hit(studied))) ? studied : title;
      return coreGroups.some(group=>group.filter(hit=>hit(fallbackText)).length>=Math.max(3,Math.ceil(0.8*group.length)));
    }
    // Existing or offline plans have no bilingual concept groups. Match a specific
    // query in the paper itself, with support for CJK and one-concept spaces.
    return principal === true || groups.some(group=>{
      const required=group.length===1?1:Math.max(2,Math.ceil(group.length*0.45));
      return group.filter(hit => hit(studied)).length >= required;
    });
  };
}

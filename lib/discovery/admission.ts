// Admission is distinct from provider ranking and from scientific review. Only the
// title and abstract say what a result is about; a venue, query or citation does not.
export type TopicRule = {subject: string[]; focus: string[]; context?: string[]};

export function positiveResearchScope(text: string) {
  return (text || "").split(/(?:排除|不包括|不考虑|不关注|不纳入|(?:^|[.。;；])\s*不要|\b(?:excluding|exclude|but not|do not include)\b)/iu)[0].trim();
}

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
  if (!Array.isArray(value)) return [];
  return value.slice(0,4).flatMap(row => {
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
  }).join(" ");
  const regex=new RegExp("(?:^| )"+pattern+"(?= |$)","u");
  return (text:string)=>regex.test(text);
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

export function discoveryAdmission(name:string,scope:string,coreQueries:string[],rules:TopicRule[] = []) {
  const compiled = rules.map(rule => ({
    subject: rule.subject.filter(alias => !rule.context?.includes(alias)).map(phrase),
    focus: rule.focus.map(phrase),
    context: (rule.context || []).map(phrase),
  }));
  const coreGroups = coreQueries.map(positiveResearchScope).map(terms).filter(group=>group.length>=3).map(group=>group.map(phrase));
  const groups = [positiveResearchScope(name||""),positiveResearchScope(scope),...coreQueries.map(positiveResearchScope)]
    .map(terms).filter(g=>g.length).map(group=>group.map(phrase));
  return (candidate:{title:string;abstractText:string})=>{
    const title=normalized(candidate.title || "");
    const raw=(candidate.title || "")+" "+(candidate.abstractText || "");
    const text=normalized(raw);
    const studied=normalized(objectEvidence(raw));
    if (compiled.length) {
      const inContext = compiled.filter(rule=>!rule.context.length || rule.context.some(hit=>hit(text)));
      if (!inContext.length) return false;
      if (inContext.some(rule=>rule.subject.some(hit=>hit(studied)) && (!rule.focus.length || rule.focus.some(hit=>hit(text))))) return true;
      // A nearly literal hit on a specific core query may use terminology absent
      // from the planned aliases. A single generic keyword is never this fallback.
      const fallbackText = inContext.some(rule=>rule.subject.some(hit=>hit(studied))) ? studied : title;
      return coreGroups.some(group=>group.filter(hit=>hit(fallbackText)).length>=Math.max(3,Math.ceil(0.8*group.length)));
    }
    // Existing or offline plans have no bilingual concept groups. Match a specific
    // query in the paper itself, with support for CJK and one-concept spaces.
    return groups.some(group=>{
      const required=group.length===1?1:Math.max(2,Math.ceil(group.length*0.45));
      return group.filter(hit => hit(studied)).length >= required;
    });
  };
}

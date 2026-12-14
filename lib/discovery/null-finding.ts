import { citedResult } from "./claim-measurements.ts";

// A real quote can omit "no evidence for" immediately before the quoted
// object. Detect clear reversals, not the general relevance of a paper.
// Null results, limits and questions that allow either outcome remain useful.
const outcomes = [
  /\b(?:correlations?|associations?)\b|相关性|关联性|相关(?!研究|工作|问题|文献)/giu,
  /\bsignals?\b|信号/giu,
  /\beffects?\b|效应/giu,
  /\bpeaks?\b|峰值|谱峰/giu,
  /\boscillations?\b|振荡/giu,
  /\bviolations?\b|违背|违反/giu,
  /\btrends?\b|趋势/giu,
  /\bdifferences?\b|差异/giu,
  /\bimprovements?\b|改进|提升/giu,
];
const negative = /\b(?:no(?! (?:prior |additional |extra )?(?:assumptions?|restrictions?|requirements?|training|tuning|preprocessing|priors?)\b)|(?:absence|lack) of|without (?:any |finding |detecting )?(?:significant |statistical )?evidence(?: of| for)?|non-?detection of|(?:did|do|does|could|can|was|were|have|has) not (?:find|observe|detect|see|show|reveal|confirm|establish|demonstrate|provide)|fail(?:s|ed)? to (?:find|observe|detect|confirm))\b|未(?:能|曾)?(?:发现|证实|观察到|检测到|探测到|检出|显示|测得|观测到|找到)|没有(?:发现|证实|检测到|显著|足够|观察到|探测到|检出)|无(?:显著|明显|统计学)/iu;
const negativeAfter = /^\s*(?:(?:is|was|are|were|has been|have been)\s+(?:not (?:statistically )?(?:significant|found|detected|observed|confirmed)|insignificant)\b|(?:在统计上)?(?:并不显著|不显著|未检出|未被(?:证实|检出)))/iu;
const affirmative = /\b(?:detect(?:ion|ed|s|ing)?|confirm(?:ed|s|ing|ation)?|observ(?:ed|e|es|ing)|found|finds?|show(?:s|ed)?|reveal(?:ed|s)?|demonstrat(?:ed|es?|ing)|significant|evidence (?:of|for)|establish(?:ed|es)?)\b|检出|探测到|检测到|测得|发现|证实|观察到|观测到|显著|证据|表明存在/iu;
const eitherOutcome = /\b(?:upper (?:limits?|bounds?)|non-?detections?|whether|null results?|constraints? on|search(?:es|ing)? for)\b|上限|上界|阴性结果|零结果|是否|寻找|搜索/iu;
const previous = /\b(?:earlier|prior|past|previous|other) (?:work|surveys?|researchers?|experiments?|papers?|studies|analyses|investigations?|data|reports?|observations?|results?)\b|前人|其他研究|先前研究|以往研究|此前研究/iu;

type Finding = {kind:number; name:string; absent:boolean; present:boolean};

function subject(prefix:string) {
  // Keep a shared label such as a chemical formula or hyphenated name even
  // across languages. A different target in the same paper must not inherit
  // the negation. Common statistical qualifiers alone are not a name.
  const tail = prefix.split(/\b(?:of|a|an|the|for|no|any|or|and|in|on|by|to|with|is|are|was|were|strong|positive|significant|find|found|show|detect(?:ion|ed|s|ing)?|observ(?:e|ed|es|ing)|confirm(?:ed|s|ing|ation)?|reveal(?:ed|s)?|demonstrat(?:ed|es?|ing)|establish(?:ed|es)?|observational|measured)\b|检出|发现|显著|检测到|观察到|探测到|证实|的|测得|有|存在|[，,():：]/iu).at(-1) || "";
  return tail.trim().replace(/^了\s*/u,"")
    .replace(/^[Cc]haracteristic\s+(?=[A-Z][a-z]{2,}[ -][A-Z][a-z]{2,}\b)/u,"")
    .replace(/\b(?:spatial|angular|statistical|statistically|significant|clear|direct|strong|convincing)\b|角度?|空间|统计学|明显|显著/giu,"").replace(/\s+/gu," ").trim();
}

function sameSubject(a:string,b:string) {
  if (a.toLowerCase() === b.toLowerCase()) return true;
  // A pair of named authors can appear with a dash or a space. Leave
  // numbers, short labels, signs, formulae and lowercase compounds intact.
  const dash = /\b([A-Z][a-z]{2,})-(?=[A-Z][a-z]{2,}\b)/gu;
  return a.replace(dash,"$1 ") === b.replace(dash,"$1 ");
}

function deniesOutcome(prefix:string, suffix:string) {
  const marker = negative.exec(prefix);
  if (!marker) return false;
  if (/^(?:lack|absence) of$/iu.test(marker[0]) && /\b(?:not|never|without) (?:a |an |the )?$/iu.test(prefix.slice(0,marker.index))) return false;
  // "No evidence of a signal" denies the signal. "No evidence of lag
  // in the signal" denies a property of the signal. Bind the negation
  // to its object, not to an arbitrary later mention in the same clause.
  const object = prefix.slice(marker.index + marker[0].length).trim()
    .replace(/^(?:(?:any|statistically|significant|convincing|compelling|clear|strong|direct|sufficient|credible|measurable)\s+)*(?:evidence|signs?|indications?|detection|support)\s+(?:of|for)\s+/iu, "");
  if (/\b(?:of|in|for|on|to|from|against|within|during|using|with|as|when|among|between|while|that|through|showed|detected|found|observed|before|after)\b|变化|差异|减弱|增强/iu.test(object)) return false;
  return !/^\s*(?:(?:中|里|上|之间)的?|的(?:强度|频率|噪声|变化|污染|延迟)|(?:存在|出现|受到)(?:显著|明显)?(?:污染|延迟|变化|干扰))/u.test(suffix);
}

function findings(text:string) {
  const entries:Finding[] = [];
  const normalized = text.normalize("NFKC").replace(/[‐‑‒–—−]/gu,"-").replace(/\s+/gu," ");
  for (const clause of normalized.split(/[;；。!?！？]|\.(?=\s|$)|\b(?:but|however|whereas|although|yet)\b|(?:但|而本研究|然而)/iu)) {
    if (previous.test(clause)) continue;
    for (const [kind,pattern] of outcomes.entries()) {
      for (const match of clause.matchAll(pattern)) {
        const before = clause.slice(Math.max(0,match.index-120),match.index);
        const after = clause.slice(match.index+match[0].length,match.index+match[0].length+55);
        const local = before.split(/[,，]|\b(?:and|nor)\b/iu).at(-1) || "";
        const denied = deniesOutcome(local,after);
        const absent = denied || negativeAfter.test(after);
        const present = !absent && !eitherOutcome.test(clause) &&
          (affirmative.test(before) || /^\s*(?:(?:was|is|were|are) (?:detected|observed|confirmed|statistically significant|significant)\b|显著|的?证据|得到证实)/iu.test(after));
        if (absent || present) entries.push({kind,name:subject(local),absent,present});
      }
    }
  }
  return entries;
}

// Do not schedule a reported absence as evidence for the same positive
// outcome. A separate study of limits or null results keeps its priority.
export function deniedRequestedFinding(scope:string) {
  const targets = findings(scope).filter(f=>f.present && f.name);
  return (sentence:string) => {
    if (!targets.length) return false;
    const results = findings(sentence);
    return targets.some(target=>results.some(result=>
      result.absent && result.kind===target.kind && sameSubject(result.name,target.name)));
  };
}

// Only the surrounding sentence can reveal a negation across a cut in a
// long abstract. Never add it to the quoted evidence or import an affirmative
// result from an unrelated paragraph. One guard belongs to a single paper.
export function nullFindingGuard(document:string) {
  let full:Finding[] | undefined;
  return (claim:string, cited:string[]) => {
    if (!claim || !cited.length) return false;
    const requested = findings(claim).filter(f => f.present);
    if (!requested.length) return false;
    const linked = cited.map(text => findings(citedResult(document,text.trim())));
    const all = full ??= findings(document);
    return requested.some(target => {
      const same = (item:Finding) => item.kind === target.kind && (!target.name || sameSubject(item.name,target.name));
      const denied = (items:Finding[]) => items.some(item => item.absent && same(item));
      const affirmed = (items:Finding[]) => items.some(item => item.present && same(item));
      // A study may report a detection and a null result for different samples.
      if (linked.some(items => affirmed(items) && !denied(items))) return false;
      if (linked.some(denied)) return true;
      return denied(all) && (Boolean(target.name) || !affirmed(all));
    });
  };
}

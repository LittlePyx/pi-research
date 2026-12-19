import { citedResult } from "./claim-measurements.ts";

// A real quote can omit "no evidence for" immediately before the quoted
// object. Detect clear reversals, not the general relevance of a paper.
// A required null result must in turn be reported by the cited study.
// Upper limits and questions that allow either outcome remain distinct.
// These extra outcome kinds can veto a reversal across languages. They
// never count as proof and do not make two generic signals equivalent.
const hellingsDowns = /(?:\bHellings[- ](?:and )?Downs\b|赫林斯[- ]?唐斯)\s*(?:(?:angular|spatial|quadrupolar)\s+|的|角度?|空间|四极)?(?:correlations?\b|相关性?)/giu;
const eclipse = /\bsecondary eclipses?(?: signals?)?\b|次食(?:信号)?/giu;
const outcomes = [
  hellingsDowns, eclipse,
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
const negative = /\b(?:none of (?:our |the )?(?:samples?|experiments?|runs?|observations?|data ?sets?) (?:show(?:s|ed)?|reveals?|revealed|detect(?:s|ed)?)|no(?! (?:prior |additional |extra )?(?:assumptions?|restrictions?|requirements?|training|tuning|preprocessing|priors?)\b)|(?:absence|lack) of|without (?:a |any )?(?:firm |clear |significant )?detection of|without (?:any |finding |detecting )?(?:significant |statistical )?evidence(?: of| for)?|non-?detection of|(?:did|do|does|could|can|was|were|have|has) not (?:find|observe|detect|see|show|reveal|confirm|establish|demonstrate|provide|yield|obtain)|fail(?:s|ed)? to (?:find|observe|detect|confirm))\b|未见(?!过|数据|样本|训练)|(?:未(?:能|曾)?|没能)(?:发现|证实|观察到|检测到|探测到|检出|显示|测得|观测到|找到)|没有(?:获得|得到|观测到|找到|发现|证实|检测到|显著|足够|观察到|探测到|检出)|无(?:显著|明显|统计学)/iu;
const negativeAfter = /^\s*(?:(?:(?:did|does|do) not reach (?:statistical )?significance|remain(?:s|ed)? undetected|(?:has|have) not been (?:observed|found|detected))\b|(?:is|was|are|were|has been|have been)\s+(?:not (?:(?:statistically|conclusively) )?(?:significant|seen|found|detected|observed|confirmed)|absent(?: (?:from|in))?|insignificant)\b|(?:在统计上)?(?:并不显著|不显著|未检出|未被(?:证实|检出|检测到|观测到|探测到|发现)))/iu;
const affirmative = /\b(?:detect(?:ion|ed|s|ing)?|confirm(?:ed|s|ing|ation)?|observ(?:ed|e|es|ing)|found|finds?|show(?:s|ed)?|reveal(?:ed|s)?|demonstrat(?:ed|es?|ing)|significant|evidence (?:of|for)|establish(?:ed|es)?)\b|检出|探测到|检测到|测得|发现|证实|观察到|观测到|显著|证据|表明存在/iu;
const eitherOutcome = /\b(?:upper (?:limits?|bounds?)|non-?detections?|whether|null results?|constraints? on|search(?:es|ing)? for)\b|上限|上界|阴性结果|零结果|是否|寻找|搜索/iu;
const previous = /\b(?:earlier|prior|past|previous|other) (?:work|surveys?|researchers?|experiments?|papers?|studies|analyses|investigations?|data|reports?|observations?|results?)\b|前人|其他研究|先前研究|以往研究|此前研究/iu;

// An alternative in the question is not a demand for a null result.
// A forecast, conditional statement or field-wide status report is not
// this paper's actual measurement. Keep their veto against an affirmative.
const indefiniteNull = /\b(?:whether|or|could detect|might|if|possible|hypothetical|assuming|would (?:report|not [a-z]+|detect)|forecast\w*|simulat\w*|mocks?|synthetic|projected|even without|unless|(?:in|using|from|on|any|of) (?:the )?(?:model|control (?:data|sample)|injected (?:signal|data))|spurious|injection tests?|training (?:data|set)|(?:the |our )?model (?:showed|predicted|shows)|others (?:reported|found|showed))\b|能否|是否|或|假设|预测|模拟|也(?:行|可以|收)|如果|若|可能/iu;
const background = /\b(?:literature|so far|to date|to our knowledge|review(?:ed|s)?|a previous|was previously|previously reported)\b|已有文献|文献中|截至目前|迄今为止|据我们所知|此前有研究/iu;
type Finding = {kind:number; name:string; sample:string; absent:boolean; present:boolean; explicit:boolean; clause:string};

// Keep explicit sample labels and catalogue designations apart. Never
// infer a match by removing a component letter or looking across clauses.
function sampleLabel(clause:string) {
  const labels = new Set<string>();
  for (const m of clause.matchAll(/(?:\b(?:[Ss]ample|[Gg]roup|[Cc]ohort)\s+|样本\s*|组别\s*)([A-Z](?:[0-9]{1,3})?|\d{1,3})(?![A-Za-z0-9_-])/gu))
    labels.add("sample " + m[1]);
  for (const m of clause.matchAll(/\b(?:[A-Z][a-zA-Z0-9]{1,14}-\d{1,7}|[A-Z]{2,6}\s?\d{3,8})\s?[b-z]\b/gu))
    labels.add(m[0].replace(/\s/gu,""));
  return labels.size === 1 ? [...labels][0] : "";
}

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
    .replace(/^(?:(?:any|statistically|significant|convincing|compelling|clear|strong|direct|sufficient|credible|measurable|firm|robust|conclusive)\s+)*(?:evidence|signs?|indications?|detection|support)\s+(?:(?:was|is|has been) (?:found|obtained|seen) )?(?:of|for|supporting)(?:\s+(?:the (?:existence|presence) of\b\s*)?|$)/iu, "");
  if (/\b(?:of|in|for|on|to|from|against|within|during|using|with|as|when|among|between|while|that|through|showed|detected|found|observed|before|after)\b|变化|差异|减弱|增强/iu.test(object)) return false;
  return !/^\s*(?:(?:中|里|上|之间)的?|的(?:强度|频率|噪声|变化|污染|延迟)|(?:存在|出现|受到)(?:显著|明显)?(?:污染|延迟|变化|干扰))/u.test(suffix);
}

// A definite reference in the next sentence is only unambiguous when
// the previous sentence names a single type of eclipse in the same study.
function referencedEclipse(text:string,document:string) {
  if (!/\bthe eclipses?\b/iu.test(text) || !/\bsecondary eclipses?\b/iu.test(document)) return text;
  const index=document.indexOf(text.trim());
  if (index<0 || index!==document.lastIndexOf(text.trim())) return text;
  const before=document.slice(0,index).split(/(?<=[.!?])\s+/u).filter(Boolean).at(-1) || "";
  return (before+text).replace(/\bsecondary eclipses?\b/giu,"").match(/\beclipses?\b/giu)?.length===1 &&
    /\bsecondary eclipses?\b/iu.test(before) && !/\b(?:primary|previous|earlier|other|different)\b/iu.test(before)
    ? text.replace(/\bthe eclipses?\b/iu,"the secondary eclipse") : text;
}

function findings(text:string, document="") {
  const entries:Finding[] = [];
  const normalized = referencedEclipse(text,document).normalize("NFKC").replace(/[‐‑‒–—−]/gu,"-").replace(/\s+/gu," ");
  for (const clause of normalized.split(/[;；。!?！？]|\.(?=\s|$)|\b(?:but|however|whereas|although|yet)\b|(?:但|而本研究|然而)/iu)) {
    if (previous.test(clause)) continue;
    const sample = sampleLabel(clause);
    const namedSpans: [number,number][] = [];
    for (const [kind,pattern] of outcomes.entries()) {
      for (const match of clause.matchAll(pattern)) {
        const before = clause.slice(Math.max(0,match.index-120),match.index);
        const after = clause.slice(match.index+match[0].length,match.index+match[0].length+55);
        const local = before.split(/[,，]|\b(?:and|nor)\b/iu).at(-1) || "";
        const denied = deniesOutcome(local,after);
        const absent = denied || negativeAfter.test(after);
        const named = pattern===hellingsDowns || pattern===eclipse;
        const citesEvidence = /^(?:的)?(?:观测|实验)证据/u.test(after);
        const affirmativeAfter = /^\s*(?:(?:was|is|were|are) (?:detected|observed|confirmed|statistically significant|significant)\b|显著|的?证据|得到证实)/iu.test(after) ||
          (named && !!sample && /^\s+of [A-Z][\w -]{1,24} (?:was|is) (?:detected|observed|confirmed)\b/u.test(after));
        const wantsResult = /(?:检出|观测到|探测到|检测到|看到|发现|证实)(?:了)?(?:显著的?)?\s*$/u.test(before) || citesEvidence;
        const ambiguous = /\b(?:either|whether|could|might|may|future|attempts?|possible|projected|simulat\w*|upper (?:bounds?|limits?)|non-?detections?)\b|是否|尚未|可否|能否|没有|未(?:能|曾)?(?:见|检出|观测到|探测到|检测到|看到|发现)|仿真|模拟|上限|上界|不足/iu.test(clause);
        const present = !absent && ((!ambiguous && (named ? wantsResult : citesEvidence)) ||
          ((!named || !ambiguous) && !eitherOutcome.test(clause) && (affirmative.test(before) || affirmativeAfter)));
        if (!absent && !present) continue;
        if (named) namedSpans.push([match.index,match.index+match[0].length]);
        const explicit = absent && !indefiniteNull.test(clause) && !background.test(clause);
        if (named) entries.push({kind,name:"",sample,absent,present,explicit,clause});
        else {
          const marker = absent && negative.exec(local);
          const label = marker ? local.slice(marker.index + marker[0].length) : local;
          const name = subject(label).replace(/^evidence supporting\s+/iu,"");
          // Do not require an extra translation of "signal" or "correlation"
          // when this very phrase already has an exact cross-language name.
          const withinName = explicit && namedSpans.some(([start,end]) => start<=match.index && end>=match.index+match[0].length);
          entries.push({kind,name,sample,absent,present,clause,explicit:explicit && !withinName});
          if (absent) {
            const unqualified = name.replace(/^expected\s+/iu,"");
            if (unqualified !== name) entries.push({kind,name:unqualified,sample,absent,present,clause,explicit:explicit && !withinName});
            const original = subject(local);
            if (original && name !== original) entries.push({kind,name:original,sample,absent,present,clause,explicit:false});
          }
        }
      }
    }
  }
  return entries;
}

// A non-detection at one sensitivity cannot establish a different one.
// Require the same unit, comparator and value on the eclipse itself. Do
// not borrow the primary transit depth, model amplitude or noise floor.
function eclipseThreshold(text:string) {
  const values = [...text.matchAll(/\d+(?:\.\d+)?\s*ppm(?![a-z])/giu)];
  if (!values.length) return;
  if (values.length!==1) return null;
  const value=values[0], at=value.index;
  const left=text.slice(0,at).trimEnd(), right=text.slice(at+value[0].length);
  const cmp = /(?:^|\s)(deeper than|greater than|above|at least|at or above|below|shallower than|less than|at most|at or below)$|(?:深度(?:为)?|次食(?:信号)?)(超过|大于|高于|达到|不低于|至少|小于|低于|至多|不超过|不高于)$|(>=|<=|[≥≤><])$/iu.exec(left);
  const post = /^\s*(以上|以下)/u.exec(right);
  if ((cmp && post) || (!cmp && !post)) return null;
  const target=(cmp ? left.slice(0,cmp.index) : left).trimEnd();
  if (!/(?:\bsecondary eclipses?(?: signals?)?(?: (?:with |of )?(?:a )?depth)?|次食(?:信号)?(?:的?深度)?)$/iu.test(target) &&
     !/^\s*(?:以上|以下)?的?次食/u.test(right)) return null;
  const test = cmp?.[1] || cmp?.[2] || cmp?.[3] || post?.[1];
  if (!test) return null;
  const direction = /^(?:deeper than|greater than|above|超过|大于|高于|>)$/iu.test(test) ? ">" :
    /^(?:shallower than|less than|below|小于|低于|<)$/iu.test(test) ? "<" :
    /^(?:at least|at or above|达到|不低于|至少|以上|>=|≥)$/iu.test(test) ? ">=" : "<=";
  return direction + value[0].replace(/\s*ppm$/iu,"");
}

function sameEclipseConditions(request:string, result:string) {
  const threshold=eclipseThreshold(request);
  if (threshold!==undefined && (threshold===null || threshold!==eclipseThreshold(result))) return false;
  const near=/\b(?:near[- ]infrared|NIR)\b|近红外/iu;
  const ir=/\b(?:infrared|IR|NIR)\b|红外/iu;
  if (ir.test(request)) {
    if (!ir.test(result) || near.test(request) && !near.test(result)) return false;
    if (!/(?:\b(?:infrared|IR|NIR) secondary eclipse|\bsecondary eclipses?(?: signals?)? in (?:our |the )?(?:near[- ])?(?:infrared|IR|NIR)\b|红外(?:的)?次食|在近?红外)/iu.test(result)) return false;
  }
  return true;
}

function measuredLimit(text:string, sample:string) {
  const lines=text.split(/[;；。!?！？]|\.(?=\s|$)/u);
  return lines.some(line => {
    if (sample && sampleLabel(line)!==sample) return false;
    if (background.test(line) || indefiniteNull.test(line) ||
      /\b(?:primary|failed|not|theoretical|future|could|would|will|plan|proposed)\b|主凌星|计划|不能|未(?:能)?(?:给|得|测)/iu.test(line)) return false;
    return /\b(?:we (?:set|place|report|derive|obtain|measure)|our (?:observations|data) (?:set|place)) (?:an? )?upper limit of \d+(?:\.\d+)?\s*(?:ppm|%) on (?:the )?(?:secondary )?eclipse depth\b|(?:测得|给出|得到)了?次食深度上限(?:为)?\s*\d+(?:\.\d+)?\s*(?:ppm|%)/iu.test(line);
  });
}

function supportsNull(target:Finding,item:Finding) {
  if (!item.explicit || item.kind !== target.kind || (target.sample && target.sample !== item.sample)) return false;
  if (outcomes[target.kind]===eclipse && !sameEclipseConditions(target.clause,item.clause)) return false;
  if (!target.name || target.name===item.name) return true;
  // Case and suffixes can distinguish a formula or catalogue component.
  if (/\d|\b[A-Z][A-Za-z]?\b/u.test(target.name + " " + item.name)) return false;
  return sameSubject(item.name,target.name);
}

// "X was not detected" is a passive statement of a null result,
// not a missing measurement, when that is all the question asks for.
// Both complements must be the entire named observable. An added value,
// qualifier, comparison, or second target keeps the usual attribution veto.
export function matchesPassiveNull(claim:string,source:string) {
  const asked = /^(?:请|希望|想要)?(?:找(?:到)?|查找|寻找|推荐|检索)?(?:报告了?)?未检出(.{1,60}?)的(?:观测)?(?:研究|论文)$/u.exec(claim);
  const reported = /^(?:the )?(.{1,70}?) (?:was|were) not detected$/iu.exec(source);
  if (!asked || !reported) return false;
  const bare = (phrase:string) => {
    const text = phrase.normalize("NFKC").replace(/[‐‑‒–—−]/gu,"-").trim();
    for (const kind of outcomes) {
      const first = text.matchAll(kind).next().value;
      if (!first || first.index+first[0].length!==text.length) continue;
      const label = text.slice(0,first.index).trim();
      if (!label) return (kind===eclipse || kind===hellingsDowns) ? {kind,label} : undefined;
      // Retain an exact short identifier or compound name in either language.
      if (kind!==eclipse && kind!==hellingsDowns && /^[A-Z][a-zA-Z0-9]{1,18}(?:-[A-Z][a-zA-Z0-9]{1,18})?$/u.test(label))
        return {kind,label};
    }
  };
  const a = bare(asked[1]), b = bare(reported[1]);
  return !!a && !!b && a.kind===b.kind && a.label===b.label;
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
export function findingRequirement(claim:string) {
  const parsed=findings(claim);
  return {absent:parsed.filter(f=>f.explicit),requested:parsed.filter(f=>f.present)};
}

export function nullFindingGuard(document:string) {
  let full:Finding[] | undefined;
  return (claim:string | ReturnType<typeof findingRequirement>, cited:string[]) => {
    if (!claim || !cited.length) return false;
    const {absent,requested}=typeof claim==="string" ? findingRequirement(claim) : claim;
    if (!requested.length && !absent.length) return false;
    const evidence = cited.map(text => citedResult(document,text.trim()));
    const linked = evidence.map(text => findings(text,document));
    // Non-detection is a finding in its own right. A detection, an
    // upper limit alone, or a result for a different object cannot
    // support it. Do not import negative evidence from another paragraph.
    if (absent.some(target => !linked.some(items => items.some(item => supportsNull(target,item))) ||
        (outcomes[target.kind]===eclipse && /(?:且|并|还)(?:要求|需)?(?:给出|报告|测得).{0,14}上限|\band (?:also )?(?:give|set|report|provide)\w* (?:an? )?upper limit/iu.test(target.clause) &&
         !evidence.some(text => measuredLimit(text,target.sample))))) return true;
    if (!requested.length) return false;
    return requested.some(target => {
      const same = (item:Finding) => item.kind === target.kind && (!target.name || sameSubject(item.name,target.name));
      const citesSubject = (item:Finding) => !target.sample || item.sample === target.sample;
      const affirmed = (items:Finding[]) => items.some(item => item.present && same(item) && citesSubject(item));
      const denied = (items:Finding[]) => items.some(item => item.absent && same(item) &&
        (!target.sample || !item.sample || citesSubject(item)));
      if (target.sample && !linked.some(affirmed) && linked.some(items =>
        items.some(item => same(item) && item.sample && !citesSubject(item)))) return true;
      // A study may report a detection and a null result for different samples.
      if (linked.some(items => affirmed(items) && !denied(items))) return false;
      if (linked.some(denied)) return true;
      const all = full ??= findings(document);
      return denied(all) && (Boolean(target.name) || !affirmed(all));
    });
  };
}

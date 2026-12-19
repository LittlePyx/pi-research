import {namedSignals} from "../direct-measurement.ts";

// A real quote can report a high numerical significance and still be
// qualified by its authors. Use only the cited result and an explicit
// reference to it in the next sentence. This check never grants support.
// Expressions tied to a result. "Marginal likelihood", weak flux and
// a small physical signal do not by themselves indicate weak evidence.
const tentative = /\b(?:tentative(?:ly)?|inconclusive(?! (?:events?|outcomes?|trials?|cases?|responses?)\b)|unconfirmed|(?:weak|preliminary|marginal|insufficient|suggestive|possible) (?:evidence|detection|indications?)|evidence (?:is|remains?) (?:too )?(?:weak|inconclusive)|hints? (?:of|at|for)|possible (?:emission |absorption )?(?:signals?|detections?|correlations?|eclipses?)|(?:what )?may be an? (?:emission |absorption )?signal)\b/iu;
const significance = /\b(?:marginal(?:ly)? (?:\([^()]{1,48}\) )?(?:correlations?|signals?|significan(?:ce|t)|reductions? in flux)|detec(?:t|ted) (?:\w+ ){0,6}marginally|only marginal(?:ly)?|marginally detect\w*|(?:is|remains?|still) (?:insufficient|marginal)|(?:at|with) (?:very )?low (?:confidence|significance)|not (?:statistically )?significant|(?:compatible|consistent) with (?:statistical fluctuations|(?:no|zero) (?:eclipse|signal|correlation|effect|(?:night[ -]?side |day[ -]?side )?emission)))/iu;
const incomplete = /\b(?:not (?:yet )?(?:secure|conclusive|confirmed)|not (?:be )?confirmed|not convincingly (?:detect|establish|demonstrate|confirm)|yet to be (?:independently )?confirmed|(?:remains?|is|are|still|therefore) (?:only )?(?:uncertain|provisional)|(?:needs?|requires?) (?:further |independent |observational |experimental )?confirmation|(?:needed|required) to confirm|confirmation [^.;]{0,68}requires? (?:more|additional|further) (?:data|observations))\b/iu;
const uncertainZh = /疑似|尚不足以|证据(?:尚|还|仍)?不(?:足|充分)|初步(?:结果|证据|的|检出|迹象)|暂定|尚无定论|尚未(?:得到)?(?:确认|证实)|(?:待|需(?:更多数据来?)?)(?:进一步|独立)?(?:确认|证实|验证)|仍不确定|(?:尚)?(?:不能|无法|未能)(?:确认|证实|排除噪声)|可能(?:检出|存在|是发射)|存在的可能性|似乎(?:出现|存在)|微弱(?:证据|迹象|下降)|(?:较?低置信度|仅有边缘|边缘显著)|证据(?:仍|尚)?较?弱|边缘性?(?:证据|检出)/u;
// An explanation left open is not an established cause. Absence of firm
// evidence is weaker than the result itself, even when stated numerically.
const unresolved = /\b(?:(?:no|without (?:a|any)) (?:firm|strong|conclusive|robust|convincing|clear) (?:detection|evidence|indication)|not (?:provide|obtain) (?:a )?(?:firm|strong|conclusive) (?:detection|evidence)|(?:cannot|can not|could not) (?:fully )?(?:exclude|rule out)|(?:appears?|is|are) (?:quite )?unlikely|putative (?:indication|evidence)|highly uncertain|still (?:unresolved|unsolved)|remains? unresolved)\b|尚未解决|未能(?:可靠|确切)检出|(?:没有|尚无)(?:强|确切|有力|可靠)证据|不能排除|不太可能|很大不确定性/iu;
const unsettled = /\b(?:evidence (?:(?:for|of) [^,.;]{1,44} )?(?:is|remains?) (?:only )?(?:weak|tentative)|(?:independent |further )?confirmation (?:of [^,.;]{1,50} )?(?:is )?(?:still )?(?:required|needed)|(?:needs?|requires?) (?:further |independent |observational |experimental ){2,3}confirmation|(?:consistent|compatible) with (?:random )?noise|could (?:however )?be (?:a )?(?:statistical fluctuation|noise))\b/iu;
const caveat = (s:string) => unsettled.test(s) || unresolved.test(s) || tentative.test(s) || significance.test(s) || incomplete.test(s) || uncertainZh.test(s);
const observation = /\b(?:detect\w*|measurements?|redshifts?|bias|accelerations?|violations?|evidence|observations?|signals?|correlations?|effects?|variability|eclipses?|emission|presence|trends?|changes?|origins?|optimal(?:ity)?|regimes?|amplitudes?|calibration|increases?|flux|differences?|dependen(?:ce|t)|variations?)\b|探测|检出|测得|发现|证据|信号|相关|效应|次食|辐射|变化|变异|趋势|存在|来源|起源|振幅|校准|机制|流量|最优|显著|差异|显著依赖|加速度|偏差|红移|违反|观测|测量/iu;
const definite = /\b(?:detect(?:ed|ion|s)?|demonstrat\w*|identif(?:y|ies|ied)|establish\w*|confirm\w*|show(?:s|ed|n)?|conclusiv\w*|definitiv\w*|firm|robust|observed|found|measured|reveals?|significant)\b|检出|探测到|检测到|证实|证明|显示|表明|确认|显著|确定|确凿|发现|观察到|测得/iu;
// Strip the verb of an explicit negative finding before looking for an
// affirmative claim. The null-finding check still requires its own evidence.
const affirms = (s:string) => definite.test(s.replace(
  /\b(?:did|do|does|could|can|has|have|was|were) not (?:detect(?:ed)?|confirm(?:ed)?|establish(?:ed)?|observe(?:d)?|find|measure(?:d)?)\b|\bnon[- ]?detection\b|(?:未(?:能|曾)?|没能|没有)(?:证实|检测到|探测到|检出|显示|确认|发现|测得|观察到)/giu, ""));
const backReference = /^(?:independent |further )?confirmation of (?:this|these)|^its (?:amplitude|calibration|origin)\b|\b(?:this|that|these|those) (?:results?|signals?|detections?|measurements?|findings?|observations?)\b|^(?:(?:however|therefore),? )?(?:its (?:significance|detection|confirmation)|the (?:result|signal|detection|measurement|finding|observation)|it (?:is|remains|could))\b|(?:这|该|本次|上述)(?:次|一|项)?(?:发现|结果|信号|检出|测量|观测)/iu;
// A constraint on the origin, calibration or amplitude of a confirmed
// signal cannot be used to dispute the detection, or vice versa.
const absence=/\bno (?:statistically )?significant\b|(?:没有|并未|未|无)(?:发现|观察到)?[^，。]{0,23}显著/iu;
const forecast=/\b(?:assume|assuming|suppose)\b[^.;]{0,220}\b(?:detectability|detection prospect|would be detectable)\b|假设[^。；]{0,60}可探测性/iu;
const estimates=/\b(?:detectability|prospects? for|could detect|would detect|whether|upper limits?|search(?:es)? for)\b|可探测性|可检出性|能否|上限|是否/iu;
const variation = /\b(?:variability|variations?|(?<!statistical )fluctuations?|changes?|increases?|decreases?|reductions? in flux)\b|变异|变化|波动|增加|减少/iu;
const detection = /\b(?:eclipses?|emission|signals?)\b|次食|辐射|信号/iu;
const correlation = /\bcorrelations?\b|相关性?/iu;
const normalize = (s:string) => s.normalize("NFKC").replace(/[‐‑‒–—]/gu,"-").replace(/\s+/gu," ");
const parts = (s:string) => normalize(s).split(/[。;；！？!?]|\.(?=\s|$)/u).map(x=>x.trim()).filter(Boolean);
const property = (s:string) =>
  /\b(?:(?:physical |astrophysical )?(?:origin|mechanism)|physical nature|astrophysical source|as (?:the |its |a )?source|interpretation|explanations?)\b|天体物理过程|来源|起源|成因|机制|由[^,。;]{1,30}(?:引起|产生|造成|导致)/iu.test(s) ? "origin" :
  /\bamplitude\b|振幅|(?:该)?信号的强度/iu.test(s) ? "amplitude" :
  /\bcalibration\b(?! (?:data|observations|files|stars|targets|images|measurements|samples)\b)|校准(?!数据|资料|样本|图像)/iu.test(s) ? "calibration" :
  /\bsource distance\b|源距离/iu.test(s) ? "distance" : "";
const subject = (s:string) =>
  property(s.replace(/\bof (?:an? )?(?:physical|astrophysical) origin\b/iu,"")) || (
  /\b(?:the |measured )?background (?:was|is|remains)\b|背景(?:与|是)/iu.test(s) ? "background" :
  /\boptimal(?:ity)?\b|最优/iu.test(s) ? "optimum" :
  /\bdependen(?:ce|t)\b|依赖/iu.test(s) ? "dependence" :
  /\bdifferences?\b|差异/iu.test(s) || variation.test(s) ? "variation" :
  correlation.test(s) ? "correlation" : detection.test(s) ? "signal" :
  /\bregimes?\b|区间|显著[^，。]{1,12}区/iu.test(s) ? "regime" : "");
// Compare a band-integrated result and its individual channels separately.
const band = (s:string) =>
  /\bred (?:band|channel)|红色通道/iu.test(s) ? "red" :
  /\bblue (?:band|channel)|蓝色通道/iu.test(s) ? "blue" :
  /(?:\b([ubvrijhksygz])(?:[_-]?[s])?[- ]band\b|\b([ubvrijhksygz])(?:[_-]?[s])?\s*波段)/iu.exec(s)?.[0].replace(/[\s_-]|band|波段/giu,"").toLowerCase() || ( /\bwhite[ -]?light|白光/iu.test(s) ? "broad" :
  /\b(?:colou?r|spectral|individual|separate) (?:channels?|bands?)\b|(?:彩色|颜色|光谱|各个|各个?波段)通道/iu.test(s) ? "single" :
  /\b(?:near[ -]?infrared|NIR)\b|近红外/iu.test(s) ? "nir" : /\binfrared\b|红外/iu.test(s) ? "infrared" : /\boptical\b|光学/iu.test(s) ? "optical" : "");
const clauses = (s:string) => s.split(/,?(?=并(?:且|且还)?(?:得到|报告|观测|测得|检出|确认|发现|识别|给出))|\s+(?=although (?:the|its) |even though )|,\s*(?=whose )|\s+and (?=(?:only )?(?:weak|tentative|marginal|preliminary) evidence)|,(?=\s*(?:in contrast to|unlike|we |(?:the|this|its|our) (?:detection|signal|study|observations|data|origin|physical|amplitude|interpretation)|本次观测|该信号|本次检出))|,\s*(?=(?:but|whereas|while|although|yet|though|along with|and (?=detect|confirm|report|find|observe))\b|但|不过|然而|而|在样本|样本\s*[a-z0-9]|(?:物理)?起源)|\s+and (?=(?:we )?(?:detect(?:ed)?|confirm(?:ed)?|report(?:ed)?|find|found|observe(?:d)?|measure(?:d)?|obtain(?:ed)?|identify|identified)\b)/iu);
const order = (s:string) =>
  /\bfirst (?:emission )?(?:signal|peak)|第一(?:个)?(?:发射)?信号/iu.test(s) ? 1 :
  /\bsecond (?:emission )?(?:signal|peak)|第二(?:个)?(?:发射)?信号/iu.test(s) ? 2 :
  /\b(?:different|another) (?:peak|signal|detection)|另一(?:个)?信号/iu.test(s) ? 3 : 0;
const sampleName = (s:string)=> /(?:\b(?:sub)?sample\s+|样本\s*)([a-z](?![a-z])|\d{1,2}(?!\d))/iu.exec(s)?.[1].toLowerCase() || "";
const matches = (s:string,target:string) => !target || !subject(s) ||
  s.split(/ (?:and|or) |与|和|或/iu).some(part=>subject(part)===target);

function qualified(s:string) {
  return absence.test(s) || caveat(s
    .replace(/\b(?:earlier|previous(?:ly)?|prior) tentative\b(?=[^,.;]{0,80}\b(?:is|was|has been) (?:independently )?confirmed\b)/giu,"")
    .replace(/\b(?:not|no longer|excluding|rather than) (?:a )?(?:tentative|inconclusive|unconfirmed|uncertain|provisional)\b|(?:并非|不要|不再是?)(?:待确认|初步)/giu,"")
    .replace(/\bconfirm(?:ed|s)? (?:an? |the )?(?:(?:earlier|previous(?:ly)?) tentative|tentative (?=[^,]{1,74} (?:in (?:an )?earlier|previously|in previous)))\b/giu,"")
    .replace(/\b(?:in (?:a |the )?(?:previous|earlier|prior) (?:study|work)|which was [^,]{0,48} in (?:previous|earlier|prior) (?:studies|work))[^,]*/giu,"")
    .replace(/\bconfirm(?:ed|s)? (?:an? |the )?(?:earlier |previous )?tentative (?=[^,]{1,100}\breported by\b)/giu,"")
    .replace(/\b(?:while |although )?(?:earlier|previous|prior) (?:studies|work) (?:showed|reported|found) [^,]*/giu,"")
    .replace(/(?:先前|此前)(?:的工作)?仅(?:有|给出)初步证据/gu,"")
    .replace(/^(?:unlike|in contrast to|不同于)[^,]+,\s*/iu,""));
}

function doubts(s:string,target:string,channel:string,claim:string) {
  if (!qualified(s)) return false;
  return clauses(s).some((part,i,all)=>{
    const kind=subject(part);
    if (kind && kind!==target && !matches(part,target)) return false;
    if (order(part) && order(part)!==order(claim) && (order(claim) || order(part)>1)) return false;
    if (absence.test(part) && (!target || !subject(part))) return false;
    if (!qualified(part) || channel && band(part) && band(part)!==channel) return false;
    const sample=sampleName(part), wantedSample=sampleName(claim);
    if (sample && wantedSample && sample!==wantedSample) return false;
    if (all.length>1) {
      if (sample && !wantedSample && i>0 && sampleName(all[i-1])) return false;
      if (wantedSample && /\b(?:another|a different) sample\b|另一(?:个)?样本/iu.test(part) &&
          all.some(v=>v!==part && sampleName(v)===wantedSample)) return false;
      const wanted=namedSignals(claim), here=namedSignals(part);
      const elsewhere=all.filter(v=>v!==part && !qualified(v) && definite.test(v)).map(namedSignals);
      if (wanted.size && here.size && [...wanted].every(token=>!here.has(token) &&
          elsewhere.some(set=>set.has(token)))) return false;
    }
    if (subject(part) || !i) return matches(part,target);
    if (sampleName(part)) return sampleName(part)===sampleName(claim);
    return matches(all[i-1],target);
  });
}

const needsReview = (text:string) => caveat(text) || absence.test(text) || forecast.test(text) || /\bmarginal\b/iu.test(text);

export function observationConfidence(document:string) {
  // Keep the common path cheap during library reads. A full document is
  // shared only by checks on this paper, never by unrelated papers.
  let full:string | undefined;
  let rows:string[] | undefined;
  let hasCaveat:boolean | undefined;
  return (claim:string,citations:string[]) => {
    if (!citations.length || !claim) return false;
    claim = normalize(claim);
    if (!definite.test(claim) || !observation.test(claim)) return false;
    full ??= normalize(document);
    hasCaveat ??= needsReview(full);
    if (!hasCaveat && !citations.some(c=>needsReview(normalize(c)))) return false;
    const claims=parts(claim).flatMap(s=>clauses(s).filter(part=>affirms(part) &&
      observation.test(part) && !doubts(s,subject(part),band(part),part)));
    if (!claims.length) return false;
    const source = rows ??= parts(full);
    const cited=citations.flatMap(parts);
    return claims.some(c=>{
      const target=subject(c), channel=band(c);
      const chemical=namedSignals(c),sample=sampleName(c);
      if (!estimates.test(c) && [...cited,...source].some(t=>forecast.test(t) &&
          (cited.includes(t) || channel && channel===band(t)) && !(channel && band(t) && channel!==band(t)))) return true;
      const named=(v:string)=> channel && band(v)===channel || sample && sampleName(v)===sample ||
        !!chemical.size && [...namedSignals(v)].some(name=>chemical.has(name));
      if((channel || sample || chemical.size) && !cited.some(named) &&
          source.some(t=>named(t) && doubts(t,target,channel,c))) return true;
      // A small change and evidence for a significant change describe different things.
      if (target==="variation" && /\bstatistically significant\b|显著/iu.test(c) &&
          cited.some(t=>clauses(t).some(part=>/\bmarginal (?:change|increase|decrease|reduction)\b/iu.test(part) &&
            !/\bstatistically significant\b/iu.test(part) && !(channel && band(part) && channel!==band(part))))) return true;
      if (target && !cited.some(t=>matches(t,target) && subject(t)) &&
          source.some(t=>subject(t)===target && doubts(t,target,channel,c))) return true;
      // Transport chunks can cut a sentence in two. Restore only a sentence
      // containing the actual wording and explicit references to that result.
      // A repeated fragment must not silently select the first occurrence.
      return cited.some(text=>{
        let found=false;
        for (const [i,sentence] of source.entries()) {
          if (text!==sentence && (text.length<8 || !sentence.includes(text))) continue;
          found=true;
          if (doubts(sentence,target,channel,c)) return true;
          const next=source[i+1] || "";
          if (matches(sentence,target) && backReference.test(next) && doubts(next,target,channel,c)) return true;
        }
        return !found && doubts(text,target,channel,c);
      });
    });
  };
}

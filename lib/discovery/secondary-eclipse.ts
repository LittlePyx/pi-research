// A planetary eclipse, a transit and a precision estimate can appear
// together in the same abstract. Test what the reported depth describes.
type Passage = {quote:string;row:string;body:boolean};
const fold=(s:string)=>s.normalize("NFKC").replace(/[–‑‐−]/gu,"-").replace(/\s+/gu," ").trim();
const secondary=/\bsecondary[- ]eclipses?\b|次食/iu;
const depth=/\bdepths?\b|深度|食深/iu;
const upper=/\b(?:upper[- ](?:bounds?|limits?)|observational limits?)\b|上限|上界/iu;
const host=/\b(?:exo[- ]?planets?|extrasolar planets?|hot jupiters?|planetary companions?)\b|系外行星|热木星/iu;
const ground=/\b(?:ground[- ]based|from the ground|CFHT|Canada[- ]France[- ]Hawaii Telescope|ESO's NTT|ESO VLT)\b|地面|地基/iu;
const infrared=/\b(?:near[- ]?(?:infrared|IR)|NIR|[JHK]s?[- ]band)\b|近红外|[JHK]s?\s*波段/iu;
const target=(s:string)=>host.test(s)&&ground.test(s)&&infrared.test(s);
export function secondaryDepthRequest(scope:string) {
  if (!secondary.test(scope)) return false;
  const s=fold(scope);
  return target(s) && (depth.test(s)||upper.test(s)) &&
    !/\b(?:simulat\w*|synthetic|plans?|uncertaint\w*|feasibility|forecasts?|methodology)\b|理论模拟|不确定度|可行性/iu.test(s);
}

const simulationSource=/\b(?:only (?:synthetic|simulated|mock|artificial) (?:data|observations|signals|spectra)|the following (?:simulation|simulated example)|all (?:the )?[\w-]* ?(?:data|spectra|measurements) (?:are|were) (?:simulated|artificial|mock|synthetic))\b|以下是模拟|仅使用模拟/iu;
const speculative=/\b(?:can|cannot|should|would|could|might|may|will|aim\w*|assum\w*|expect\w*|future|plan\w*|hypothetical|theoretical|anticipat\w*|forecast\w*|predict\w*|mock|simulat\w*|inject\w*|artificial|synthetic|earlier|previous\w*|literature|others?|reported by|et al|tentative\w*|marginal\w*|putative|spurious|not|unable|rather than|instead of)\b|模拟|假设|人造|将来|计划|拟用|可能|预期|预测|预计|有望|他人|前人|未能|没有|并非|无法|初步|疑似/iu;
const wrongSource=/\b(?:space[- ](?:based|photometry|telescopes?|observations?)|and (?:we )?(?:fit|discuss|compare|model|analy[zs]e)|spitzer|JWST|HST|TESS|ultraviolet|visible[- ]light|mid[- ]infrared|primary (?:eclipse|transit)|eclipsing binary)\b|空间望远镜|空间观测|主凌星|近紫外|未检出|\b(?:transit depth|undetectable)\b/iu;
const retracted=/\b(?:the|this|our) (?:apparent |reported |claimed )?(?:eclipse |secondary eclipse )?(?:depth|signal|result|detection|measurement|limit)\b[^.!?。]{0,80}\b(?:invalid|tentative|uncertain|spurious|due to|artifact|artefact|incorrect|unreliable|systematic|not confirmed)\b|\bwe (?:withdraw|retract) (?:this|the|our) (?:depth|limit|detection|measurement)\b|(?:这[一个次]*|该|此次|上述)(?:次食|信号|测量|结果|检出|探测|上限).{0,15}(?:不确定|系统误差|失效|撤回|不可信)/iu;
const unrelated=/\b(?:uncertainty|noise|precision|scatter|error|sensitivity|duration|timing|eccentricity|albedo|modulation|temperature|residuals?)\b|误差|不确定度|精度|食时|时刻|偏心率|反照率|温度/iu;
const own=/\b(?:we (?:also )?(?:find|found|detect(?:ed)?|report(?:ed)?|measure[ds]?|determine[d]?|derive[d]?|obtain(?:ed)?|place[d]?|set)|our (?:measurements?|observations?|data)|measurements? of .{1,50} yield)\b|(?:我们|本文|本研究).{0,32}(?:测得|得到|获得|给出)/iu;
const quantity=/\b(?:eclipse depth|(?:a|the) depth (?:of|for)|depth of (?:the )?secondary eclipse)\b|次食深度|次食食深/iu;
const amplitude=/(?:^|[\s=(<≤]|为)\d+(?:\.\d+)?(?:\s*(?:±|\+\/?-)\s*\d+(?:\.\d+)?)?\s*(?:%|ppm\b|percent\b|per cent\b|parts? per million\b)/iu;
function result(s:string) {
  // A non-detection may still establish an explicitly reported upper
  // limit. Keep every other qualification, including simulated data.
  if (upper.test(s)) s=s
    .replace(/\bwe did not detect (?:its|the) secondary eclipse,? but (?=(?:set|place|report) (?:an? )?upper limit)/iu,"we ")
    .replace(/未检出(?=.{0,14}次食,但给出次食深度上限)/u,"");
  const where=quantity.exec(s);
  if (!where || !own.test(s)) return false;
  // A number before the depth must itself be the reported limit or
  // depth. Do not borrow a percentage from an unrelated signal.
  const before=s.slice(0,where.index),after=s.slice(where.index);
  const bound=/(?:%|ppm|percent|per cent) (?:upper (?:limit|bound) )?(?:on (?:the |a )?(?:secondary )?)?$/iu;
  return (amplitude.test(after) || amplitude.test(before) && bound.test(before)) &&
    ![speculative,unrelated,wrongSource].some(re=>re.test(s));
}
const method=/\b(?:from the ground|photometr\w*|observations?|measurements?|data|light curves?)\b|测光|光变曲线|光度|观测/iu;
export function secondaryDepthEvidence(scope:string,abstract:string,[main,...support]:Passage[]) {
  const quote=fold(main.quote),row=fold(main.row),article=fold(abstract);
  if (!result(quote)||!result(row)||retracted.test(row)||retracted.test(article)||simulationSource.test(article)) return false;
  const allowLimit=upper.test(scope)||/\blimits?\b/iu.test(scope);
  const either=/\bor (?:an? |the )?(?:observational |empirical )?(?:upper[- ])?(?:limits?|bounds?)\b|\bor (?:measured |a )?(?:depths?|measurements?|detections?)\b|或(?:者)?(?:给出|观测)?(?:上限|上界)|(?:上限|上界)或(?:者)?(?:实测|测量|检出|次食深度)/iu.test(scope);
  if (upper.test(quote) ? !allowLimit : allowLimit&&!either) return false;
  if (secondary.test(quote) && target(quote) && method.test(quote)) return true;
  // An adjacent, explicitly cited observation can supply the object,
  // instrument and band for a depth reported in the following sentence.
  if (main.body || !/\b(?:its|these observations|these data|this light curve)\b|这些观测|该行星/iu.test(quote)) return false;
  const end=article.indexOf(quote);
  if (end<=0||end!==article.lastIndexOf(quote)) return false;
  return support.some(c=>{
    if(c.body)return false;
    const source=fold(c.quote),context=fold(c.row),at=article.indexOf(source);
    return at>=0 && at===article.lastIndexOf(source) && at+source.length<=end &&
      /^[\s.。]*$/u.test(article.slice(at+source.length,end)) &&
      secondary.test(source) && target(source) && method.test(source) &&
      !speculative.test(context) && !wrongSource.test(context);
  });
}

// A reported detection may be qualitative. Object-specific reversals
// are checked independently, also when a quotation covers multiple targets.
function detects(part:string) {
  return fold(part).split(/[。;!?]|\.(?=\s|$)/u).some(line=>{
    if (upper.test(line) || speculative.test(line) || retracted.test(line)) return false;
    return /\bwe (?:directly )?(?:detect(?:ed)?|report (?:the |a )?detection of) (?:an? |the |its )?secondary[- ]eclipse\b|(?:我们|本文).{0,24}(?:探测到|检出)了?(?:该行星的)?次食/u.test(line.toLowerCase()) ||
      result(line) && /\b(?:detect(?:ed|ion)?)\b|检出|探测到/iu.test(line);
  });
}

// Check the wording actually shown to a reader, including both translations.
// A depth and a limit with identical digits do not mean the same thing.
export function eclipseClaimConflict(claim:string,citations:string[]) {
  if (!secondary.test(claim)) return false;
  const s=fold(claim);
  if (/\b(?:detected|detect|detection of) (?:an? |the |its )?secondary[- ]eclipse\b|(?:探测到|检出)了?(?:该行星的)?次食/iu.test(s) &&
      !/\b(?:no|not|non[- ]detection|could|may|might|would)\b|没有|未检出|未能/iu.test(s) &&
      !citations.some(detects)) return true;
  if (!depth.test(s)) return false;
  if (!amplitude.test(s) || !/\b(?:reports?|report(?:ed|ing)|measur\w*|dete\w*|limits?|bounds?|obtain\w*)\b|\bdepth (?:of|is|was)\b|测[量得]|给出|报告|上限|检出|深度[为是]/iu.test(s)) return false;
  return !citations.some(part=>{
    const evidence=fold(part);
    return result(evidence) && upper.test(s)===upper.test(evidence);
  });
}

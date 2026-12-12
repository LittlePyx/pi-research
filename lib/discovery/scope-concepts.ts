// Equivalences describe methods and targets, independent of journal, title and identifier.
const krylov=/\bkrylov\b|克雷洛夫/iu;
const lowRank=/low[- ]rank|rank[\s$\-]*(?:k|r)\b.{0,25}approximat|truncated.{0,18}(?:svd|singular)|低秩|截断.{0,8}奇异值/iu;
const temperature=/temperatures?|气温|温度/iu;
const trees=/tree[-‐– ]rings?|latewood density|wood density|ring widths?|\bMXD\b|树轮|木材密度/iu;
const cache=/\bcach(?:e|es|ing|ed)\b|缓存/iu;
const load=/\b(?:rates?|loads?|delivery|transmissions?|memory[- ]rate)\b|传输|负载|速率/iu;
const worst=/worst[- ]case|\bpeak\b|(?:all|arbitrary|every|any) (?:possible )?(?:users?['’]? )?(?:demands?|requests?)|最坏|峰值|任意请求/iu;
const cavity=/\bcavit(?:y|ies)\b|oscillator|bosonic|谐振腔|微波腔|玻色|振子/iu;
const correction=/\bQEC\b|error[- ]correct|纠错/iu;
const lifetime=/lifetime|logical (?:error|relaxation)|break[- ]?even|coherence time|寿命|错误率/iu;

export function sharedCacheScope(scope:string) {
  return cache.test(scope) && worst.test(scope) &&
    /共享(?:广播)?(?:链路|信道)|(?:common|single|shared) (?:broadcast |multicast )?(?:link|channel)|一条广播/iu.test(scope);
}

export function cavityExperimentScope(scope:string) {
  return cavity.test(scope) && correction.test(scope) && lifetime.test(scope) && /实验|实测|experiment|measured/iu.test(scope);
}

export const worstCaseEvidence = (text:string) => worst.test(text);

export function comparableScopeText(value:string) {
  return value.normalize("NFKC").replace(/[‐‑‒–—−]/gu,"-").replace(/\s+/gu," ").trim();
}
const ownFinding=/^(?:\s*(?:here[, ]+)?we (?:present|study|show|prove|reconstruct|develop|introduce|compute|establish|address)|\s*(?:in this (?:paper|study|work)|our (?:method|result|reconstruction)))|\bwe (?:resolve|prove|reconstruct)\b/iu;

export function principalScopeMatch(scope:string,title:string,abstractText:string):boolean|undefined {
  scope=comparableScopeText(scope);
  title=comparableScopeText(title);
  abstractText=comparableScopeText(abstractText);
  const paper=title+" "+abstractText;
  if (krylov.test(scope) && lowRank.test(scope)) {
    const main=[title,...abstractText.split(/[.!?。！？]/u).filter(s=>ownFinding.test(s))].join(" ");
    return krylov.test(main) && lowRank.test(main);
  }
  if (trees.test(scope) && temperature.test(scope) && /重建|reconstruct/iu.test(scope)) {
    const target=temperature.test(title) || abstractText.split(/[.!?。！？]/u).some(s=>temperature.test(s) && /reconstruct|temperature history|重建/iu.test(s));
    return trees.test(paper) && target;
  }
  if (sharedCacheScope(scope)) {
    if (!cache.test(paper)) return false;
    if (/no server transmission|without (?:any )?server transmission|无服务器传输/iu.test(abstractText)) return false;
    if (!worst.test(abstractText) && /(?:average|expected|平均)[- ]?(?:delivery |transmission )?(?:rate|load|负载|速率)/iu.test(abstractText)) return false;
    // A candidate can state the achieved load without naming a "tradeoff".
    // Whether it uses the required link and proves the requested bound is audited later.
    if (load.test(abstractText) && worst.test(abstractText) &&
        /coded cach|caching scheme|cache (?:size|memory)|memory[- ]rate|编码缓存|缓存容量/iu.test(paper)) return true;
  }
  if (cavityExperimentScope(scope) && cavity.test(paper) && correction.test(paper) && lifetime.test(paper) &&
      /logical qubit|encoded qubit|bosonic (?:code|qubit)|逻辑(?:量子)?比特|玻色码/iu.test(paper)) return true;
  return undefined;
}

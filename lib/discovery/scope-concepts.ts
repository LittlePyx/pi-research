// Equivalences describe methods and targets, independent of journal, title and identifier.
const krylov=/\bkrylov\b|克雷洛夫/iu;
const lowRank=/low[- ]rank|rank[\s$-]*(?:k|r)\b.{0,25}approximat|truncated.{0,18}(?:svd|singular)|低秩|截断.{0,8}奇异值/iu;
const temperature=/temperatures?|气温|温度/iu;
const trees=/tree[-‐– ]rings?|latewood density|wood density|ring widths?|\bMXD\b|树轮|木材密度/iu;
const cache=/\bcach(?:e|es|ing|ed)\b|缓存/iu;
const load=/\b(?:rates?|loads?|delivery|transmissions?|memory[- ]rate)\b|传输|负载|速率/iu;
const worst=/worst[- ]case|\bpeak\b|(?:all|arbitrary|every|any) (?:possible )?(?:users?['’]? )?(?:demands?|requests?)|最坏|峰值|任意请求/iu;
const cavity=/\bcavit(?:y|ies)\b|oscillator|bosonic|谐振腔|微波腔|玻色|振子/iu;
const correction=/\bQEC\b|error[- ]correct|纠错/iu;
const lifetime=/lifetime|logical (?:error|relaxation)|break[- ]?even|coherence time|寿命|错误率/iu;

export function sharedLinkScope(scope:string) {
  return /共享(?:广播)?(?:链路|信道)|(?:common|single|shared) (?:broadcast |multicast )?(?:link|channel)|一条广播/iu.test(scope);
}

export function sharedCacheScope(scope:string) {
  return cache.test(scope) && worst.test(scope) && sharedLinkScope(scope);
}

export function cavityExperimentScope(scope:string) {
  return cavity.test(scope) && correction.test(scope) && lifetime.test(scope) && /实验|实测|experiment|measured/iu.test(scope);
}

export const worstCaseEvidence = (text:string) => worst.test(text);

// Experimental parameters in a simulation do not establish that an
// experiment was performed. Keep mixed studies for full evidence review.
function simulationAlone(text:string) {
  const simulated=/\b(?:numerical simulations?|simulations? (?:using|with|of) (?:experimentally |physically )?realistic|we (?:numerically (?:calculate|demonstrate|simulate|evaluate|show)|simulate)|(?:using|via|through|by) (?:our |a |the )?(?:computer |numerical )?simulations?|simulation results (?:show|indicate|demonstrate|suggest))\b|数值模拟|仿真结果|通过仿真/iu;
  if (!simulated.test(text)) return false;
  const observation=/\b(?:experimentally (?:(?:measure|demonstrate|achieve|realize|observe)d?|implement(?:ed)?|verif(?:y|ied))\b|(?:our |the )?(?:experiment|experimental (?:results?|data|implementation|demonstration|realization|setup|measurements?))\b|we (?:also |then |directly )?(?:measur(?:e|ed)|observ(?:e|ed)|fabricat(?:e|ed)|implement(?:ed)?|realiz(?:e|ed))\b|measured (?:logical|cavity|qubit|storage|error|lifetime)|in our (?:device|system|prototype|experiment)|(?:implement|demonstrate|verify|realize|test)(?:d|ed)? experimentally)|实测|实验(?:实现|表明|验证|测得|演示|数据|结果)|在实验中/iu;
  return !text.split(/[.!?。！？;；]/u).some(part=>observation.test(part)&&
    !/\b(?:prior|previous|future|proposed|hypothetical|without) (?:work|experiments?|an? experiment)|\b(?:no|without) (?:experimental|measured)|(?:已有|未来|尚无)实验/iu.test(part));
}

const higherDimension=/\b(?:qudit|qutrit|ququart)s?\b|三能级逻辑|四能级逻辑/iu;

// A qubit may be present in the circuit without being the encoded state.
export function hasDifferentEncoding(scope:string,text:string) {
  return /logical qubits?|逻辑(?:量子)?比特/iu.test(scope) && !higherDimension.test(scope) &&
    /(?:logical|encoded|error[- ]corrected) (?:qudit|qutrit|ququart)|(?:qudit|qutrit|ququart) (?:encoding|lifetime|memory|error correction)|(?:encode|encoding) (?:an? |the )?(?:qudit|qutrit|ququart)|三能级逻辑|四能级逻辑/iu.test(text);
}

export function comparesQubit(text:string) {
  const subject=text.split(/\b(?:versus|vs|over|compared (?:to|with)|relative to)\b|相较于|相比|对比基准/iu)[0];
  return /(?:logical|encoded) qubit|qubit (?:lifetime|logical error rate)|逻辑(?:量子)?比特/iu.test(subject) &&
    !higherDimension.test(subject);
}

export function contradictsCavityExperiment(scope:string,title:string,abstractText:string) {
  if (!cavityExperimentScope(scope)) return false;
  if (!/\bsimulat|\bnumerical|模拟|仿真|数值计算/iu.test(scope) && simulationAlone(abstractText)) return true;
  // A qubit mentioned in a motivation or as an ancilla is not the stored
  // state. Only exclude an explicit different target, never missing detail.
  return /logical qubits?|逻辑(?:量子)?比特/iu.test(scope) && !higherDimension.test(scope) &&
    ((higherDimension.test(title) && higherDimension.test(abstractText)) || hasDifferentEncoding(scope,abstractText)) &&
    !/logical qubit|encoded qubit|encode (?:a |the )?qubit|qubit (?:memory|encoding)|逻辑(?:量子)?比特/iu.test(title+" "+abstractText);
}

export function comparableScopeText(value:string) {
  return value.normalize("NFKC").replace(/[‐‑‒–—−]/gu,"-").replace(/\s+/gu," ").trim();
}
const ownFinding=/^(?:\s*(?:here[, ]+)?we (?:present|study|show|prove|reconstruct|develop|introduce|compute|establish|address)|\s*(?:in this (?:paper|study|work)|our (?:method|result|reconstruction)))|\bwe (?:resolve|prove|reconstruct)\b/iu;

export function treeTemperatureScope(scope:string) {
  return trees.test(scope) && temperature.test(scope) && /重建|reconstruct/iu.test(scope);
}

export function principalScopeMatch(scope:string,title:string,abstractText:string):boolean|undefined {
  scope=comparableScopeText(scope);
  title=comparableScopeText(title);
  abstractText=comparableScopeText(abstractText);
  const paper=title+" "+abstractText;
  if (krylov.test(scope) && lowRank.test(scope)) {
    const main=[title,...abstractText.split(/[.!?。！？]/u).filter(s=>ownFinding.test(s))].join(" ");
    // A low-rank input or perturbation is different from computing a
    // low-rank approximation. Keep sparse metadata for abstract recovery.
    if (abstractText.trim().length>=120 && /approximat|truncated|\bSVD\b|近似|逼近|截断/iu.test(scope) &&
        !/approximat|truncat|\bSVD\b|singular (?:values?|vectors?)|matrix (?:sketch|compress)|low[- ]rank (?:reconstruction|factorization|decomposition|projection)|近似|逼近|奇异值|截断|低秩(?:分解|重构|投影)/iu.test(paper)) return false;
    return krylov.test(main) && lowRank.test(main);
  }
  if (treeTemperatureScope(scope)) {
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

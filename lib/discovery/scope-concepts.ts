// Equivalences describe methods and targets, independent of journal, title and identifier.
const krylov=/\bkrylov\b|克雷洛夫/iu;
const lowRank=/low[- ]rank|rank[\s$\-]*(?:k|r)\b.{0,25}approximat|truncated.{0,18}(?:svd|singular)|低秩|截断.{0,8}奇异值/iu;
const temperature=/temperatures?|气温|温度/iu;
const trees=/tree[-‐– ]rings?|latewood density|wood density|ring widths?|\bMXD\b|树轮|木材密度/iu;
const ownFinding=/^(?:\s*(?:here[, ]+)?we (?:present|study|show|prove|reconstruct|develop|introduce|compute|establish|address)|\s*(?:in this (?:paper|study|work)|our (?:method|result|reconstruction)))|\bwe (?:resolve|prove|reconstruct)\b/iu;

export function principalScopeMatch(scope:string,title:string,abstractText:string):boolean|undefined {
  const paper=title+" "+abstractText;
  if (krylov.test(scope) && lowRank.test(scope)) {
    const main=[title,...abstractText.split(/[.!?。！？]/u).filter(s=>ownFinding.test(s))].join(" ");
    return krylov.test(main) && lowRank.test(main);
  }
  if (trees.test(scope) && temperature.test(scope) && /重建|reconstruct/iu.test(scope)) {
    const target=temperature.test(title) || abstractText.split(/[.!?。！？]/u).some(s=>temperature.test(s) && /reconstruct|temperature history|重建/iu.test(s));
    return trees.test(paper) && target;
  }
  return undefined;
}

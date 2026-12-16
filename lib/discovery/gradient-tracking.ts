// Attaching a paper to a convergence question needs a result for the
// requested algorithm. Tracking objects and tracking gradients share an
// English word, as do synchronous and asynchronous variants of a method.
const gradient=/\bgradient[-‐‑– ]track(?:ing|ers?)\b|梯度(?:跟踪|追踪)/iu;
const asynchronous=/\b(?:async|asynchronous(?:ly)?|asynchrony)\b|异步/iu;
const decentralized=/\b(?:decentrali[sz]ed|peer[- ]to[- ]peer)\b|去中心化|分散式/iu;
const distributed=/\b(?:distributed|multi[- ]agent|networked agents)\b|分布式|多智能体/iu;
const neighbors=/\bneighbou?rs?\b|邻居|相邻节点/iu;
const linear=/\blinear (?:rate|convergence)|\bconverg\w*\s+linearly\b|(?<![次超非])线性收敛/iu;
const convergence=/\b(?:converg(?:ence|es?|ing|ed)|exponential stability|exponentially stable)\b|收敛|指数稳定/iu;
const theory=/\b(?:prov(?:e[ds]?|en)|proofs?|theorems?|theoretical(?:ly)?|guarantee[sd]?)\b|理论|证明|保证/iu;
const empirical=/\b(?:empirical(?:ly)?|experiments?|numerical(?:ly)?|simulat\w*)\b|实验|实测|数值结果|模拟/iu;
const assertion=/\b(?:preserves?|converges?|prov(?:e[ds]?|en)|establish\w*|achieve\w*|ensures?|obtain\w*|guarantee[sd]?|show\w*|demonstrat\w*|observ\w*|is exponentially stable)\b|证明|实现|保持|得到|具有|保证|表明|发现|可收敛/iu;
const competing=/\b(?:synchronicity|synchronous(?:ly)?|baseline|other (?:algorithm|method)|different (?:algorithm|method)|centrali[sz]ed|gradient descent|parameter server|unrelated|separately|disabled|instead|consensus iteration)\b|(?<!异)同步|基线|另一(?:方法|算法)|集中式|梯度下降|共识迭代|参数服务器/iu;
const indirect=/\b(?:prior|earlier|previous\w*|known|conjectur\w*|hypothesi\w*|whether|unprov\w*|open (?:question|problem)|no|not|never|cannot|disprov\w*|doubt\w*|expect\w*|unclear|they|assum(?:e[ds]?|ing)|convergence (?:estimate|assumption|hypothesis)|uses? (?:our|the) convergence|if [^,.]{1,75}converges?|fail\w*|unlike|compa(?:re\w*|rison)|propose to|aim\w* to|future|may|might|could|would)\b|前人|已有|之前|此前|猜想|有望|尚未|并未|不能|无法|对比|比较|试图|尚无|没有|不(?:存在|具有|能|再|会|保证|成立|适用|收敛)|是否|尚待|预期|猜测|假设.{0,30}收敛/iu;

export function requestsTrackingResult(request:string) {
  return gradient.test(request) && asynchronous.test(request) && convergence.test(request) &&
    !/\b(?:diverg\w*|counterexamples?|non[- ]?convergence|without (?:using )?gradient[- ]tracking)\b|反例|发散|不收敛|(?:无需|不用|不采用)梯度/iu.test(request);
}

type Passage={quote:string;row:string;unit:{id:string;text:string}};

// Do not use an uncited part of the title or abstract to supply the method.
// A second quotation can identify the subject of an adjacent result. Keep
// such references inside one evidence unit and reject a change of method.
function linked(setup:Passage,result:Passage) {
  if (setup.unit.id!==result.unit.id) return false;
  const text=setup.unit.text;
  const end=text.indexOf(setup.quote)+setup.quote.length;
  const start=text.indexOf(result.quote);
  if (start<end) return false;
  const gap=text.slice(end,start);
  if (competing.test(gap)||indirect.test(gap)||gradient.test(gap)) return false;
  const triggered=/\btrigger(?:ed|ing)\b|触发/iu;
  if (triggered.test(setup.quote) && triggered.test(result.quote)) {
    return !gap.trim() || convergence.test(gap) && gap.split(/[。.!?！？](?=\s|$)/u).filter(s=>s.trim()).length===1 &&
      triggered.test(gap);
  }
  return !gap.trim() && /\b(?:this|our|the (?:proposed|above)) (?:method|algorithm|scheme|protocol)\b|该(?:方法|算法|方案)|本算法/iu.test(result.quote);
}

export function supportsTrackingResult(request:string,parts:Passage[]) {
  const method=(s:string)=>{
    if (!gradient.test(s)||!asynchronous.test(s)) return false;
    if (decentralized.test(s) || neighbors.test(s) && /\b(?:local|agents?|sends?|exchange\w*)\b|局部|发送|交换|智能体/iu.test(s)) return true;
    return !decentralized.test(request) && (!distributed.test(request)||distributed.test(s));
  };
  // A single long quotation can span a change of subject. Check the
  // source for qualifiers even if the quotation itself is cropped.
  const cites=parts.filter(t=>!indirect.test(t.row)&&!competing.test(t.row)).flatMap(t=>
    t.quote.split(/(?<=[;；。！？!?])\s*|(?<=\.)(?<!\bi\.e\.|\be\.g\.)\s+(?=[A-Z])/u)
      .filter(Boolean).map(quote=>({...t,quote})));
  return cites.some(result=>{
    if (!assertion.test(result.quote)||!convergence.test(result.quote)) return false;
    if (theory.test(request) && (empirical.test(result.row) ||
        !(theory.test(result.quote)||/\b(?:we (?:show|establish)|analysis (?:shows|establishes))\b|推导|分析表明/iu.test(result.quote)))) return false;
    if (empirical.test(request) && !empirical.test(result.quote)) return false;
    if (linear.test(request) && !linear.test(result.quote)) return false;
    if (method(result.quote)) return true;
    return cites.some(setup=>method(setup.quote)&&linked(setup,result));
  });
}

export function trackingFactRules(questions:string[]) {
  return questions.some(requestsTrackingResult)
    ? ["For asynchronous gradient tracking, require the cited result to concern that algorithm, including its update mode. Quote the convergence result and the identifying method statement. Keep theoretical proofs separate from empirical observations and synchronous variants. Do not attach a paper about object tracking or gradient descent on shared terms alone."]
    : [];
}

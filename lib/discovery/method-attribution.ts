// Only use explicit denials of a method. "Not required" is compatible
// with using it, and a comparison with another method is not a use claim.
const equivalent: [RegExp,string][] = [
  [/梯度(?:跟踪|追踪)/gu,'gradient tracking'], [/误差反馈/gu,'error feedback'],
  [/近端(?:算子|操作符)/gu,'proximal operator'], [/多重?共识内循环/gu,'multi consensus inner loop'],
  [/交叉验证/gu,'cross validation'], [/重要性加权/gu,'importance weighting'],
  [/主成分分析/gu,'principal component analysis'], [/有限差分/gu,'finite differences'],
  [/数据增强/gu,'data augmentation'], [/矩阵分解/gu,'matrix factorization'],
  [/神经网络/gu,'neural network'], [/光流(?:法)?/gu,'optical flow'], [/稀疏编码/gu,'sparse coding'],
  [/自适应阈值法/gu,'adaptive thresholding'], [/谱聚类/gu,'spectral clustering'],
  [/小波去噪/gu,'wavelet denoising'], [/随机抽样/gu,'random sampling'], [/迭代精化/gu,'iterative refinement'],
];

function normalize(text:string) {
  let s=text.toLowerCase().replace(/[-‐‑–—]/gu,' ');
  if (/\p{Script=Han}/u.test(s)) for (const [term,name] of equivalent) s=s.replace(term,' '+name+' ');
  return s.replace(/\s+/gu,' ').trim();
}

// Keep comparisons, optional techniques and omissions confined to one
// run, component or version out of the whole-method check.
const excludes=/\b(?:(?:do|does|did) not (?:use|employ|adopt)|never (?:uses?|used|employs?|employed)|(?:use[ds]?|employ(?:s|ed)?) (?:neither|no)|no (?=[a-z]+(?: [a-z]+){1,4} (?:was|is) (?:used|employed)\b)|omit(?:s|ted)?|(?:avoid(?:s|ed)?|without) (?:using|employing|the use of)|(?:is|are|was|were) (?:not|never) (?:used|employed|adopted))\b|(?:并?未|不|没有)(?:使用|采用|应用|运用|用)/iu;
const contrasts=/\b(?:use[ds]?|employ(?:s|ed)?|rel(?:y|ies|ied) on|apply|applied|adopt(?:s|ed)?)\b/iu;
const instead=/(?:, | but )not (?:on )?(?!to\b|only\b)| without (?!using\b|the use of\b)/iu;
const other=/\b(?:baseline|previous|prior|earlier|traditional|compared|unlike|instead of|former|existing|competing|conventional|standard|original|reduced|their|controls?|ablation)\b|此前|原有|过去|以往|现有|先前|传统|基线|对照(?:方法|组)|(?:在|的)预热|消融/iu;
const local=/\b(?:during|in (?:one|some|an?|experiments?|the first|the last|the second)|for (?:case|training|testing|validation|the baseline)|on (?:one|the|each)|at (?:training|test|initialization)|except|original|controls?|ablation|experiments? \d+)\b|阶段|作为(?:基线|对照)|初始化|算例|预热/iu;
const sentence=/[。；;!?！？\n]|\.(?=\s|$)/u;
const split=/[。；;!?！？\n]|\.(?=\s|$)|,? +(?:but (?!not\b)|however |whereas |while |instead |although )|[，,]?(?:但|而是|然而|而(?=我们|同步|异步|在线|离线|非?凸|随机|确定性))/iu;
const resultBoundary=/ but (?=not )|[,，](?= *(?:仅对|只对|并对|同步|异步|在线|离线|随机|非?凸|确定性))|,? and (?=(?:we )?(?:(?:also|empirically) )?(?:report|prove|establish|observe|test|evaluate|measure)\b)/iu;
function omitted(text:string) {
  const names=new Set<string>();
  for (const s of text.split(split)) {
    const m=excludes.exec(s) || (contrasts.test(s) ? instead.exec(s) : null);
    if (!m) continue;
    const subject=s.slice(0,m.index).trim();
    if(other.test(subject) || local.test(subject) ||
       /\b(?:asynchronous|synchronous|offline|online)\b|同步|异步|在线|离线/iu.test(subject))continue;
    const rest=s.slice(m.index+m[0].length);
    if (local.test(rest.split(/[,，]/u)[0])) continue;
    const passive=/ (?:not|never) (?:used|employed|adopted)/u.test(m[0]);
    const list=passive?subject:rest.replace(/ (?:was|is) (?:used|employed)\b.*$/u,'')
      .replace(/(?<=[a-z]) 技术/gu,'').replace(/^任何/u,'')
      .split(/\b(?:for|so|in|to|during|on|because|when|if|which|of|yet|we|instead)\b|[。；，(（]|用于|进行|而|去除/iu)[0];
    for (const item of list.split(/[:,、]|\b(?:nor|such as|and|or|including)\b|以及|和|或|等/iu)) {
      const value=item.trim().replace(/^(?:a|an|the|any|either) +/u,'');
      // Avoid treating a shared word, a list heading or a parameter as a method.
      if (/^[a-z][a-z0-9]*(?: [a-z][a-z0-9]*){1,5}$/u.test(value) &&
          !/\b(?:mechanisms?|other|labels?|parameters?|external|additional|more|only|any|not|solely|time|neither)\b/iu.test(value))
        names.add(value);
      else if (/^\p{Script=Han}{3,10}$/u.test(value)) names.add(value);
    }
  }
  return names;
}

function affirms(s:string,name:string) {
  if(excludes.test(s)||other.test(s)||/\b(?:without|not|neither|optional|never|avoid\w*|whether|could|might|requir\w* no|compares?|versus|remove\w*)\b|未|不|没有|无需|是否|比较|对照|可选|可能/iu.test(s))return false;
  const i=s.indexOf(name);
  if(i<0)return false;
  const before=s.slice(0,i),after=s.slice(i+name.length);
  if(/[a-z]$/u.test(before)||/^[a-z]/u.test(after))return false;
  return /\b(?:us(?:e[ds]?|ing)|employ(?:s|ed|ing)?|adopt(?:s|ed|ing)?|(?:make|made|makes) use of|with|via|based on|incorporate[ds]?|appl(?:y|ies|ied|ying)) (?:[a-z]+ ){0,4}$|(?:采用|使用|运用|应用|基于|通过)(?:了)? *$/iu.test(before) ||
    /^ *(?:methods?\b|algorithms?\b|scheme\b|based\b|(?:is|was) (?:employed|used)\b|算法|方法|方案)/iu.test(after);
}

const settings=[
  [/\basynchronous\b|异步/iu, /\bsynchronous\b|同步/iu],
  [/\bnon[- ]?convex\b|非凸/iu, /(?<!non[- ])\bconvex\b|(?<!非)凸/iu],
  [/\bstochastic\b|随机/iu, /\bdeterministic\b|确定性/iu],
  [/\bonline\b|在线/iu, /\boffline\b|离线/iu],
];
const convergence=/\bconverg\w*|收敛/iu;
const proof=/\b(?:prov(?:e[ds]?|ing)|proof|establish\w*|theorem|theoretic\w*|guarantee[ds]?)\b|证明|理论|定理|保证/iu;
const deniedProof=/\b(?:not (?:yet )?(?:been )?(?:prov(?:e[ds]?|en)|establish(?:ed)?|appl(?:y|ies)|extend)|unproven|no (?:formal )?proof|fail(?:ed|s)? to prove|remains? (?:an? )?(?:open|unresolved)|open question|yet to be prov(?:en|ed)|conjectur\w*|unsupported by (?:any )?theory)\b|(?:尚?未|没有|尚无|有待|尚待|无法).{0,15}(?:证明|保证)|不适用/iu;
const empirical=/\b(?:empirical\w*|experiments?|simulations?|numerical(?:ly)?)\b|实验|实证|模拟|数值/iu;
function versionConflict(statement:string, excerpts:string[], document:string) {
  if (!convergence.test(statement) || !proof.test(statement) ||
      /\b(?:no|not|whether|lack\w*|without|neither|failed|unproven|cannot|open question)\b|没有|未|尚无|不能|无法|是否|尚待/iu.test(statement)) return false;
  const results=excerpts.filter(s=>convergence.test(s));
  for(const pair of settings)for(const [target,alt] of [pair,[pair[1],pair[0]]]){
    if (!target.test(statement) || alt.test(statement)) continue;
    const supports=(s:string)=>target.test(s)&&proof.test(s)&&!deniedProof.test(s);
    if (results.some(supports)) continue;
    if (excerpts.some(s=>supports(s)&&/\bproof\b.{0,20}\b(?:applies|extends|holds)\b|证明.{0,20}适用/iu.test(s))) continue;
    if (results.some(s=>target.test(s)&&deniedProof.test(s))) return true;
    if (results.some(s=>alt.test(s)&&!target.test(s)) &&
        !results.some(s=>!alt.test(s)&&proof.test(s))) return true;
    const mentioned=excerpts.some(s=>target.test(s));
    if (mentioned && !results.some(s=>proof.test(s))) {
      const all=document.split(split).filter(s=>target.test(s)&&convergence.test(s));
      if (all.some(s=>empirical.test(s)) && !all.some(s=>proof.test(s))) return true;
    }
  }
  return false;
}

export function methodConflict(document:string,claim:string,citations:string[]) {
  if (!claim.trim() || !citations.length) return false;
  if (convergence.test(claim) && proof.test(claim)) {
    const excerpts=citations.flatMap(s=>s.split(split)).flatMap(s=>s.split(resultBoundary));
    if(claim.split(split).some(s=>versionConflict(s,excerpts,document)))return true;
  }
  if (!excludes.test(document) && !instead.test(document) && !citations.some(s=>excludes.test(s)||instead.test(s))) return false;
  const context=citations.map(normalize);
  const statements=normalize(claim).split(split);
  const full=normalize(document);
  const denied=omitted(context.join('; '));
  // If only an unrelated sentence was quoted, do not miss an explicit
  // exclusion in the same source. Keep variants distinct if both are used.
  for(const name of omitted(full)) {
    if (!full.split(split).some(s=>affirms(s,name))) denied.add(name);
  }
  for (const name of denied) {
    if (statements.some(s=>affirms(s,name)) && !context.some(t=>t.split(split).some(s=>affirms(s,name)))) return true;
  }
  return false;
}

// A short repeated phrase must not silently choose the one reading that
// fits the claim. Numbered scope citations already have to be unique.
export function ambiguousMethodQuote(source:string, quote:string, claims:string[], shared:boolean) {
  if (!quote) return false;
  const text=source.toLowerCase(), key=quote.toLowerCase();
  if (!shared && text.indexOf(key)===text.lastIndexOf(key)) return false;
  return text.split(sentence).some(s => s.includes(key) &&
    claims.some(claim => methodConflict(s,claim,[s])));
}

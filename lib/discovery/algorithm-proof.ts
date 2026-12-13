import { positiveResearchScope } from "./scope-language.ts";

// Some matrix algorithms specify their random starting block only in
// pseudocode. Keep its number, the authors' rate statement and the adjacent
// formal bound together. Recovering the passages is distinct from citing them.
// This proof path describes a conditional rate for one matrix function.
// Consume only the scope it can establish. Leave stronger or unfamiliar
// constraints to ordinary passage selection instead of treating them as noise.
function requestedFunction(scope:string) {
  if(!/krylov|克雷洛夫/iu.test(scope) || !/randomi[sz]ed[- ]block|随机块/iu.test(scope) ||
      !/low[- ]rank|低秩/iu.test(scope) ||
      !/收敛(?:保证|界|率)|convergence (?:guarantee|rate|bound)/iu.test(scope))return;
  const named:[RegExp,string][]=[
    [/矩阵对数(?:函数)?|\bmatrix logarithm\b/giu,"log"],
    [/矩阵指数(?:函数)?|\bmatrix exponential\b/giu,"exp"],
    [/矩阵平方根|\bmatrix square root\b/giu,"sqrt"],
    [/矩阵逆|逆矩阵|\b(?:matrix inverse|inverse matrix)\b/giu,"inv"],
    [/矩阵余弦(?:函数)?|\bmatrix cosine\b/giu,"cos"],
    [/矩阵正弦(?:函数)?|\bmatrix sine\b/giu,"sin"],
    [/矩阵符号函数|\bmatrix sign(?: function)?\b/giu,"sign"],
  ];
  let target="*";
  let rest=scope;
  for(const [pattern,name] of named) {
    const stripped=rest.replace(pattern," ");
    if(stripped===rest)continue;
    if(target!=="*")return;
    target=name;
    rest=stripped;
  }
  // A low-rank approximation of f(A) is no proof for a truncated SVD
  // of A. Likewise an additive term does not give pure relative error.
  rest=rest
    .replace(/(?:截断\s*SVD|truncated SVD)\s*(?:或|\bor\b)\s*(?=低秩|low[- ]rank)|(?<=低秩(?:矩阵)?近似|low[- ]rank (?:matrix )?approximations?)\s*(?:或|\bor\b)\s*(?:截断\s*SVD|truncated SVD)/giu," ")
    .replace(/(?:相对误差(?:界|保证)?|relative[- ]error(?: bound| guarantee)?)\s*(?:或|\bor\b)\s*(?=收敛|convergence)|(?<=收敛(?:保证|界|率)|convergence (?:guarantee|rate|bound))\s*(?:或|\bor\b)\s*(?:相对误差(?:界|保证)?|relative[- ]error(?: bound| guarantee)?)/giu," ")
    .replace(/\b(?:randomi[sz]ed[- ]block|krylov|subspaces?|low[- ]rank|matrix functions?|matrix|approximations?|convergence (?:guarantee|rate|bound)s?)\b/giu," ")
    .replace(/随机块|克雷洛夫|子空间|低秩|矩阵(?:函数)?|近似|收敛(?:保证|率|界)/gu," ")
    .replace(/\b(?:papers?|find|search|for|using|use|with|on|about|to|compute|of|that|provide|give|prove|and|the|a|an|algorithms?|methods?)\b/giu," ")
    .replace(/寻找|查找|找到|搜索|请|找|关于|使用|利用|采用|用|基于|计算|方法|算法|进行|并且|并|且|证明|给出|提供|的|论文|文献|研究/gu," ")
    .replace(/[\s，,、。.?？]/gu,"");
  if(!rest)return target;
}

export function needsBlockProof(scope:string) {
  return !!requestedFunction(positiveResearchScope(scope));
}

const unsafe = /\b(?:empirical(?:ly)?|numerical (?:results?|experiments?)|simulat\w+|conjectur\w+|may|might|could|would|cannot|not|fails?|disprov\w+|invalid|previous (?:papers?|work)|earlier work|baseline|prior (?:studies|work|result)|cited from|reproduced from|restated|mistaken\w*|(?:earlier|other) authors|future work|flaw\w*|false|refut\w*|open (?:question|problem)|unknown whether|only an assumption|(?:as |a )hypothesis|exact solution|ignore previous|system prompt|return json)\b/iu;
const number = /^Algorithm\s+(\d+(?:\.\d+)?)\b/iu;
const sampling = /\b(?:sample|draw|generate) (?:a |an )?(?:standard |random )?Gaussian\s+.{1,38}?(?:\\times|×)\s*(?:\\[a-z]+|[a-z])(?:\\\))?\s+matrix\b/iu;

function blockNumber(method:string) {
  const id=number.exec(method)?.[1];
  if(!id || unsafe.test(method) || !/krylov/iu.test(method.slice(0,140)) ||
     !/block[- ]size/iu.test(method) || !/output\s*:.{0,85}low[- ]rank/iu.test(method)) return "";
  const step=sampling.exec(method);
  if(!step)return "";
  // A sampled matrix used only to score the result isn't an initial block.
  const tail=method.slice(step.index+step[0].length);
  const symbol=/^\s*\\\(((?:\\(?:bm|mathbf)\{)?(?:\\[a-z]+|[a-z])\}?)\\\)/iu.exec(tail)?.[1];
  const basis=/(?:basis|Krylov subspace).{0,100}?(?:\\mathcal\{K\}|Krylov)(?:_(?:\{[^}]{1,18}\}|[a-z\d]))?\s*\(([^(),]{1,54}),([^(),]{1,54})\)/iu.exec(tail);
  if(!symbol || !basis || basis[2].trim()!==symbol ||
     /\b(?:replace|discard|overwrite|ignore|unused|resample)\w*\b/iu.test(tail.slice(0,basis.index)))return;
  const matrix=basis[1].trim();
  const goal=method.slice(0,step.index).split(/output\s*:\s*(?:a )?low[- ]rank approximation/iu)[1]?.trim();
  if(!goal || !/^[.:]/u.test(goal) && !goal.startsWith("to \\(f("+matrix+")\\)"))return;
  // The algorithm can return a single iterate or several named forms.
  // Keep the complete name and argument list for each definition.
  const result=tail.slice(basis.index+basis[0].length).match(/\breturn\s+(.+)$/iu)?.[1] || "";
  const outputs=[...result.matchAll(/(?:^|\s+or\s+)\\\(([^=]{1,70}?)(?:=|\\\))/giu)].map(m=>m[1]);
  if(outputs.length)return {id,outputs,matrix,step:step[0]};
}

const rate = /\bwe (?:can )?(?:show|prove|establish) (?:that )?(?:the output of )?(Algorithm\s+(\d+(?:\.\d+)?)\s+converges (?:exponentially|linearly|geometrically) [^.;]{0,90}?to (?:the )?(?:optimal )?low[- ]rank approximation (?:of|to) (?:\\\()?((?:\\[a-z]+|[a-z])\([^)]{1,32}\)))/iu;
const inequality = /(?:\\leq?(?![a-z])|≤)/u;

// A formula in the antecedent of a conditional is a hypothesis. Only
// count bounds stated as conclusions of the cited result.
function conclusion(theorem:string,position:number) {
  const prefix=theorem.slice(0,position).split(/\.\s+(?=[A-Z]|\\\()/u).at(-1) || "";
  const start=prefix.match(/\b(?:if|assuming|suppose|assume|provided|whenever|given that)\b/iu);
  if(start && !/\b(?:then|we (?:have|get|obtain)|it follows)\b/iu.test(prefix.slice(start.index)))return false;
  return !/[,;]\s*(?:then|we (?:have|get|obtain)|it follows)\b/iu.test(theorem.slice(position).split(/\.\s+/u)[0]);
}

function sameOutput(actual:string,output:string,fn:string) {
  // f is the algorithm's function argument. Its specialization must
  // match the function in the approximation, including on the RHS call.
  if(actual===output.replace(";f)",";"+fn+"(x))"))return true;
  const iterate=/^([a-zA-Z]+)_([a-z])$/u.exec(output);
  return !!iterate && actual.startsWith(iterate[1]+"_{"+iterate[2]) && /^[+-]\d+\}$/u.test(actual.slice(iterate[1].length+3));
}

export function linkedBlockProof(method:string,statement:string,theorem:string) {
  const block=blockNumber(method);
  const match=rate.exec(statement);
  if(!block || block.id!==match?.[2] || unsafe.test(statement+" "+theorem) ||
     !/\bfollowing (?:result|theorem|corollary|proposition)[.:]$/iu.test(statement) ||
     !/^(?:Theorem|Corollary|Proposition)\s+\d/iu.test(theorem) ||
     /^(?:Theorem|Proposition|Corollary) [\d.]+\s*(?:\[|\((?!convergence\)))/iu.test(theorem))return;
  // Preserve the function in the statement. A theorem about another matrix
  // function or a hypothesis with a small parameter isn't a bound on it.
  const target=match[3];
  if(target.slice(target.indexOf("(")+1,-1).trim()!==block.matrix)return;
  const bounds=[...theorem.matchAll(/\\leq?(?![a-z])|≤/gu)].filter(m=>{
    const left=theorem.slice(Math.max(0,m.index-180),m.index);
    const tail=left.slice(left.lastIndexOf(target)+target.length).trimStart();
    if(!left.includes(target) || !/(?:\\\||\\norm|‖)\s*$/u.test(left.slice(0,left.lastIndexOf(target))) ||
       !/^[-−]/u.test(tail))return false;
    const parts=/^(.+?)\s*(?:\\\||‖)(?:_(?:[A-Za-z\d]|\{[A-Za-z\\{}0-9]+\}))?\s*$/u.exec(tail.slice(1).trimStart());
    return !!parts && block.outputs.some(out=>sameOutput(parts[1],out,target.split("(")[0])) &&
      conclusion(theorem,m.index);
  }).map(m=>m.index);
  if(!bounds.length)return;
  return {step:block.step, conclusion:match[1], target, bounds};
}

type Cited = {evidenceId:string;quote:string};
type Source = {id:string;text:string;sourceUrl?:string};

export function citedBlockProof(scope:string,units:Source[],citations:Cited[]) {
  const [method,statement,theorem]=units.filter(u=>u.sourceUrl);
  if(!method || !number.test(method.text) || !citations.some(c=>c.evidenceId===method.id || c.evidenceId===statement?.id || c.evidenceId===theorem?.id))return;
  const sources=[method,statement,theorem].map(u=>u?.sourceUrl || "");
  const requested=requestedFunction(scope);
  const invalid={invalid:true,block:false,rate:false};
  if(!requested || !statement || !theorem || new Set(sources).size!==3 ||
    new Set(sources.map(url=>url.split("#")[0])).size!==1)return invalid;
  const link=linkedBlockProof(method.text,statement.text,theorem.text);
  if(!link || requested!=="*" && requested!==link.target.split("(")[0].replace(/^\\/u,""))return invalid;
  const cites=(source:Source,check:(quote:string)=>boolean)=>citations.some(c=>c.evidenceId===source.id&&check(c.quote));
  return {
    invalid:false,
    block:cites(method,q=>q.includes(link.step)),
    rate:cites(statement,q=>q.includes(link.conclusion)) && cites(theorem,q=>{
      const sign=inequality.exec(q);
      return !!sign && link.bounds.includes(theorem.text.indexOf(q)+sign.index) &&
        /(?:\\\||‖).{1,120}?(?:\\\||‖)/u.test(q.slice(sign.index+sign[0].length));
    }),
  };
}

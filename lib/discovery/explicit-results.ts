import { reportsPassesOnly } from "./algorithm-bounds.ts";
import { reviewableAbstract } from "./abstract-audit.ts";
import { anotherEstimateTarget, requestsUniformEstimate, statedEstimator } from "./robust-estimator.ts";
import { answersBoundRequest } from "./bound-answers.ts";
import { boundEvidenceRequest, requiredScopeClauses } from "./scope-language.ts";

// Screening only. A second condition we cannot interpret makes this
// preference unavailable. The regular search, screens and audits still run.
type Topic = "matching" | "estimator";
const commonTerms = /\b(?:find|list|give|obtain|prove|show|papers?|studies|results?|what|is|are|the|for|on|in|at|of|a|an|with|using|by|to|that|research|about)\b|请|寻找|找|求|给出|证明|需要|有没有|多少|什么|哪些|研究|论文|方法|结果|是|的|对|在|中/giu;
const matchTerms = /\b(?:algorithms?|streams?|streaming|graph|maximum|matching|approximat\w*|space|memory|complexity|lower|bounds?)\b|(?:图|数据)?流(?:式)?|近似|最大匹配|算法|空间|内存|复杂度|下界/giu;

const estimatorTerms = /\b(?:posteriori|error|analysis|estimat(?:ors?|es?|ion)|finite|elements?|discreti[zs]ation|convection|diffusion|equations?|robust|robustness|small|low|high|or|p[eé]clet|number)\b|后验|误差|估计|分析|有限元|离散|对流|扩散|方程|鲁棒性?|稳健性?|小|低|高|或|佩克莱数/giu;
export const onlyResultTerms=(s:string,terms:RegExp)=>!s.replace(terms," ").replace(commonTerms," ").replace(/[?？\s.。,-]/gu,"");
const matchingRequest=(s:string)=>/\bmaximum matching\b|最大匹配/iu.test(s)&&/\bapproximat\w*\b|近似/iu.test(s)&&
  /\bstream(?:ing|s)?\b|流式|图流/iu.test(s)&&/\b(?:space|memory)\b|空间|内存/iu.test(s)&&
  /\blower[- ]bounds?\b|下界/iu.test(s)&&onlyResultTerms(s,matchTerms);

const estimatorRequest=(s:string,query:boolean)=>requestsUniformEstimate(s,query)&&onlyResultTerms(s,estimatorTerms);
const priorEstimateOnly=/^(?:a priori (?:error )?estimates?(?: or other equations)? (?:are adjacent|alone (?:are not enough|do not count))\.?|(?:只有|仅有)先验误差估计(?:或只讨论其他方程)?的?不算)$/iu;
export const compactResultScope=(text:string)=>text.replace(/[.。?？;,，；!\s！]/gu,"");
function topic(scope:string,q:string):Topic|undefined{
  if(!scope.trim()||!q.trim()||scope.length>460||q.length>160)return;
  const clauses=requiredScopeClauses(scope);
  const {focus,excluded}=boundEvidenceRequest(clauses,scope);
  if (!clauses.length || compactResultScope(clauses.join(" "))!==compactResultScope(scope)) return;
  if (clauses.length>2 || /不能删除|不允许|不接受|只允许|仅限|仅能|不得|排除|\b(?:must|exclude|only for|without|with no)\b/iu.test(scope)) return;
  if (clauses.every((part,i)=>excluded[i] || matchingRequest(part)) &&
      matchingRequest(focus) && matchingRequest(q))return "matching";

  if(!estimatorRequest(q,true))return;
  const ask=clauses.length===2&&clauses.some(x=>priorEstimateOnly.test(x))?
    clauses.find(x=>!priorEstimateOnly.test(x))||"":scope;
  if(estimatorRequest(ask,false))return "estimator";
}
const authored=/\bwe (?:also |then |further )?(?:prove|show|derive|obtain|establish|develop|demonstrate|present)\b|\bour (?:results?|theorems?|analysis) (?:show|imply|establish)/iu;
const indirect=/\b(?:prior|previous|earlier|cited|cites?|known|conjectur\w*|purported|possible|proposed|proposals?|open question|future|aim|hope|may|might|could|would|simulat\w*|experiments?|empirical|numerical evidence|not|no|without)\b/iu;
export function screeningResult(scope:string,queries:string[]){
  const focus=queries.length===1&&topic(scope,queries[0]);
  if(!focus)return;
  return locateStatement(scope,focus);
}

function locateStatement(scope:string,focus:Topic) {
  const target=boundEvidenceRequest(requiredScopeClauses(scope),scope).focus;
  return (abstract:string)=>{
    const rows=abstract.split(/(?<=[.!?])\s+(?=[A-Z])/u).map(s=>s.trim()).filter(s=>s.length>=8);
    if(focus==="estimator")return statedEstimator(abstract,rows);
    // The reviewer must be able to cite the statement itself. A number
    // in a definition or a reference in the introduction is insufficient.
    const context=rows.filter(s=>!indirect.test(s)&&/\bwe (?:study|consider|analy[sz]e|investigate|initiate)\b/iu.test(s));
    return rows.find(row=>row.length<=260&&authored.test(row)&&!indirect.test(row)&&
      answersBoundRequest(abstract,target,row,row,context));
  };
}

// Re-check the same citable sentence when the shortlist competes for
// deep review. A missing term alone never makes a selected paper expendable.
export function explicitReviewContrast(scope:string,query:string) {
  if (!/\b(?:matching|posteriori)\b|最大匹配|后验/iu.test(scope))return;
  const focus=topic(scope,query);
  if(!focus)return;
  const locate=locateStatement(scope,focus);
  return ({title,abstractText}:{title:string;abstractText:string})=>{
    if(!reviewableAbstract(abstractText)||/[?？]/u.test(title))return;
    const text=title+" "+abstractText;
    if(locate(abstractText))return "requested";
    if(focus==="matching"){
      if(reportsPassesOnly(title,abstractText))return "indirect";
      // An explicit cut objective without a matching problem is a
      // different target even if it has a strong streaming lower bound.
      const cut=/\b(?:max(?:imum)?[- ](?:di)?cut|maximum directed cut)\b/iu;
      if(cut.test(title)&&cut.test(abstractText)&&/\bstream(?:ing|s)?\b/iu.test(text)&&
          !/\bmatch(?:ing|ings|ed|es)?\b|匹配/iu.test(text))return "indirect";
    } else if (anotherEstimateTarget(title,abstractText)) {
      return "indirect";
    } else if (/\bconvection[- ]diffusion\b/iu.test(text)&&
        /\b(?:numerical experiments?|numerical simulations?|benchmarks?)\b/iu.test(abstractText)&&
        /\b(?:accuracy|errors?|improv\w*|performance)\b/iu.test(abstractText)&&
        !/\b(?:posteriori|estimat\w*|bounds?|uniform\w*|robust\w*|independent|reliab\w*|guarantee\w*|[Pp][eé]clet|viscosity|theorems?|proofs?)\b|后验|估计|鲁棒/iu.test(text)){
      return "indirect";
    }
  };
}
